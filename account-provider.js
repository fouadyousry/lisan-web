/* لِسان — مزوّد الحساب (Account provider)
   ------------------------------------------------------------------
   التطبيق كله بيكلم Account وبس. الملف ده بيوجّه النداءات لمزوّد واحد:
     · Firebase Auth  لو الملف موجود (حساب حقيقي، دخول من أي جهاز)
     · الطبقة المحلية  للحساب المحلي وللضيف
   الضيف بيفضل على الجهاز دايماً، عشان التطبيق يشتغل من غير نت.
   الواجهة زي ما هي بالظبط: current · signUp · signIn · signOut ·
   updateProfile · startGuest · changePassword · deleteAccount ·
   hasAccount · resetPassword · idToken
   ------------------------------------------------------------------ */
const Account = (function () {
  const local = window.LocalAccount;
  const fb = window.AccountFirebase || null;
  const hasNet = () => (typeof navigator === 'undefined' || navigator.onLine !== false);

  let deletedHook = null;

  function fbSession() {
    try { return !!(fb && fb.current()); } catch (e) { return false; }
  }

  const api = {
    provider: fb ? 'firebase' : 'local',

    async ready() {
      try { if (fb) await fb.ready(); } catch (e) {}
      return true;
    },

    /* الحساب الحقيقي الأول، وبعده جلسة الضيف/المحلي */
    current() {
      if (fb) {
        const me = fb.current();
        if (me) return me;
      }
      return local.current();
    },

    async signUp(o) {
      if (!fb) return local.signUp(o);
      if (!hasNet()) { const e = new Error('محتاج نت عشان تعمل حساب — جرّب لما النت يرجع، أو كمّل كضيف.'); e.code = 'network'; throw e; }
      return fb.signUp(o);
    },

    async signIn(o) {
      if (!fb) return local.signIn(o);
      if (!hasNet()) { const e = new Error('محتاج نت عشان تدخل — جرّب لما النت يرجع.'); e.code = 'network'; throw e; }
      return fb.signIn(o);
    },

    async startGuest() { return local.startGuest(); },

    async signOut() {
      let out = true;
      if (fb && fbSession()) { try { out = await fb.signOut(); } catch (e) { out = true; } }
      try { await local.signOut(); } catch (e) {}
      return out;
    },

    async updateProfile(patch) {
      if (fb && fbSession()) return fb.updateProfile(patch);
      return local.updateProfile(patch);
    },

    async changePassword(oldPw, newPw) {
      if (fb && fbSession()) return fb.changePassword(oldPw, newPw);
      return local.changePassword(oldPw, newPw);
    },

    async deleteAccount() {
      if (fb && fbSession()) return fb.deleteAccount();
      return local.deleteAccount();
    },

    async resetPassword(email) {
      if (!fb) { const e = new Error('تغيير الباسورد بالإيميل محتاج نت.'); e.code = 'network'; throw e; }
      return fb.resetPassword(email);
    },

    async idToken() {
      if (!fb || !fbSession()) return null;
      try { return await fb.idToken(); } catch (e) { return null; }
    },

    hasAccount() {
      if (fb && fb.hasAccount()) return true;
      return local.hasAccount();
    },

    accountsCount() {
      let n = 0;
      try { if (fb && fb.accountsCount) n += fb.accountsCount(); } catch (e) {}
      try { if (local && local.accountsCount) n += local.accountsCount(); } catch (e) {}
      return n;
    },

    /* أي حد بيمسك بيانات المستخدم لازم يعرف إن الحساب اتحذف — الهوك بيتبعت
       للمزوّدين الاتنين عشان مايفوتش حاجة */
    get onDeleted() { return deletedHook; },
    set onDeleted(fn) {
      deletedHook = fn;
      if (fb) fb.onDeleted = fn;
      if (local) local.onDeleted = fn;
    }
  };

  return api;
})();
