/* لِسان — دمج التقدم (محلي + سحابي) بلا خسارة
   ------------------------------------------------------------------
   لما الحساب يتفتح على جهاز تاني، أو لما حد كان بيلعب كضيف وبعدين عمل حساب،
   ممكن يبقى فيه نسختين من نفس التقدم. القاعدة هنا: ناخد الأحسن في كل حاجة،
   ومش بنرمي أي درس خلصه في أي نسخة.

   قواعد الدمج:
     · progress: اتحاد الدروس. الدرس اللي خلص في أي نسخة يفضل خلصان،
                 والدرجة تبقى الأعلى، والتاريخ يبقى الأحدث.
     · xp: الأعلى (مش المجموع، عشان ما نضاعفش النقاط).
     · streak: الأحدث حسب lastDay، ومش بنجمّع الستريكين.
     · srs: لكل عنصر ناخد البطاقة الأكثر تقدماً (reps أعلى، وبعدها due أبعد)،
            والأخطاء (lapses) تبقى الأعلى، وعلامة leech مش بتتمسح.
     · errors: اتحاد، والعدّاد يبقى الأعلى.
     · unlock: اتحاد.
   ------------------------------------------------------------------ */
(function (root) {
  const num = v => (typeof v === 'number' && isFinite(v) ? v : 0);
  const laterDate = (a, b) => (!a ? b : !b ? a : (String(a) >= String(b) ? a : b));

  function mergeProgress(a, b) {
    const out = {};
    const keys = new Set(Object.keys(a || {}).concat(Object.keys(b || {})));
    keys.forEach(k => {
      const x = (a || {})[k] || {};
      const y = (b || {})[k] || {};
      out[k] = {
        done: !!(x.done || y.done),
        score: Math.max(num(x.score), num(y.score)),
        at: laterDate(x.at, y.at),
      };
    });
    return out;
  }

  function mergeSrs(a, b) {
    const out = {};
    const keys = new Set(Object.keys(a || {}).concat(Object.keys(b || {})));
    keys.forEach(id => {
      const x = (a || {})[id];
      const y = (b || {})[id];
      if (!x) { out[id] = Object.assign({}, y); return; }
      if (!y) { out[id] = Object.assign({}, x); return; }
      const better = (num(y.reps) > num(x.reps)) ? y
        : (num(y.reps) < num(x.reps)) ? x
          : (String(y.due || '') > String(x.due || '') ? y : x);
      const worse = better === x ? y : x;
      out[id] = {
        ef: Math.min(num(better.ef) || 2.5, num(worse.ef) || 2.5) || 2.5,
        i: Math.max(num(better.i), num(worse.i)),
        reps: Math.max(num(x.reps), num(y.reps)),
        lapses: Math.max(num(x.lapses), num(y.lapses)),
        due: laterDate(x.due, y.due),
        q: (better.q != null ? better.q : worse.q != null ? worse.q : null),
        last: laterDate(x.last, y.last),
        leech: !!(x.leech || y.leech),
      };
    });
    return out;
  }

  function mergeErrors(a, b) {
    const out = {};
    const keys = new Set(Object.keys(a || {}).concat(Object.keys(b || {})));
    keys.forEach(k => {
      const x = (a || {})[k];
      const y = (b || {})[k];
      if (typeof x === 'number' || typeof y === 'number') { out[k] = Math.max(num(x), num(y)); return; }
      out[k] = {
        n: Math.max(num(x && x.n), num(y && y.n)),
        at: laterDate(x && x.at, y && y.at),
      };
    });
    return out;
  }

  /* الستريك: مش بناخد رقم واحد وخلاص، بنحسب الفترة اللي كل نسخة بتغطيها.
     نسخة بـ streak = n وآخر يوم D معناها إنها بتغطي الأيام من D-n+1 لـ D.
     لو الفترتين متلاصقتين أو متداخلتين (يعني المستخدم كمّل على الجهاز التاني
     من غير نت)، الناتج = طول اتحاد الفترتين. كده ستريك طويل على الموبايل
     مش بيضيع لما السحابة تبقى أقدم. لو فيه فجوة حقيقية بينهم، بناخد الفترة
     الأحدث بس — لأن الستريك وقتها فعلاً اتقطع. */
  function streakWindow(side) {
    const end = (side && side.lastDay) || null;
    const len = num(side && side.streak);
    if (!end || len <= 0) return null;
    const d = new Date(end + 'T00:00:00Z');
    if (isNaN(d.getTime())) return null;
    d.setUTCDate(d.getUTCDate() - (len - 1));
    return { start: d.toISOString().slice(0, 10), end, len };
  }

  function mergeStreak(local, cloud) {
    const a = streakWindow(local), b = streakWindow(cloud);
    if (!a && !b) return 0;
    if (!a) return b.len;
    if (!b) return a.len;
    const later = a.end >= b.end ? a : b;
    const earlier = a.end >= b.end ? b : a;
    /* متلاصقين أو متداخلين؟ (يوم بعد آخر يوم في الأقدم >= بداية الأحدث) */
    const joined = daysBetween(later.start, earlier.end) >= 0 && later.start <= addDays(earlier.end, 1);
    if (!joined) return later.len;
    const start = later.start <= earlier.start ? later.start : earlier.start;
    const end = later.end;
    return Math.max(later.len, daysBetween(start, end) + 1);
  }

  function addDays(day, n) {
    const d = new Date(day + 'T00:00:00Z');
    if (isNaN(d.getTime())) return day;
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  }

  /* بترجّع نسخة واحدة آمنة + تقرير بسيط باللي اتغير، عشان نقدر نوريه للمستخدم */
  function mergeState(local, cloud) {
    local = local || {}; cloud = cloud || {};
    const lDay = local.lastDay || null, cDay = cloud.lastDay || null;
    const newer = laterDate(lDay, cDay);
    const gapDays = daysBetween(lDay, cDay);
    const streakOut = mergeStreak(local, cloud);

    const out = {
      xp: Math.max(num(local.xp), num(cloud.xp)),
      streak: streakOut,
      /* أطول ستريك: أعلى رقم شافه أي جهاز، وما بيصغرش بالدمج */
      best: Math.max(num(local.best), num(cloud.best), streakOut),
      lastDay: newer,
      theme: local.theme || cloud.theme || null,
      placement: local.placement || cloud.placement || null,
      progress: mergeProgress(local.progress, cloud.progress),
      srs: mergeSrs(local.srs, cloud.srs),
      errors: mergeErrors(local.errors, cloud.errors),
      unlock: Object.assign({}, cloud.unlock || {}, local.unlock || {}),
    };
    const report = {
      lessonsGained: Object.keys(out.progress).filter(k => (out.progress[k].done && !((cloud.progress || {})[k] || {}).done)).length,
      xpTaken: out.xp === num(local.xp) ? 'local' : 'cloud',
      streakKept: out.streak,
      itemsTouched: Object.keys(out.srs).length,
    };
    return { state: out, report };
  }

  function daysBetween(a, b) {
    if (!a || !b) return 999;
    const d1 = new Date(a + 'T00:00:00Z').getTime();
    const d2 = new Date(b + 'T00:00:00Z').getTime();
    if (isNaN(d1) || isNaN(d2)) return 999;
    return Math.abs(Math.round((d1 - d2) / 86400000));
  }

  const API = { mergeState, mergeProgress, mergeSrs, mergeErrors, daysBetween, mergeStreak, streakWindow };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.ProgressMerge = API;
})(typeof window !== 'undefined' ? window : globalThis);
