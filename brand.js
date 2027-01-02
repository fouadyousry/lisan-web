/* brand.js */
/* الهوية في مكان واحد: الاسم والوصف والنسخة.
   تغيير اسم التطبيق = تعديل السطر ده بس (وبيتحدّث في العنوان، السبلاش،
   الشاشات، واسم الأبك على الموبايل وقت البيلد). */
window.BRAND = {
  name: 'لسان',
  name_en: 'Lisan',
  tag_ar: 'لسانك هيتفك',
  tagline_ar: 'لسان واحد… كل اللغات — دروس قصيرة، صوت واضح، وتمارين كل يوم.',
  ver: (typeof window.__VER__ === 'string' && window.__VER__) ? window.__VER__ : '2.2.0'
};

/* بيحط الاسم في عنوان الصفحة وشاشة البداية أول ما الصفحة تحمّل */
(function () {
  function apply() {
    try {
      document.title = window.BRAND.name + ' · ' + (window.BRAND.name_en || '') + ' — ' + window.BRAND.tag_ar;
      var n = document.getElementById('splashName');
      var t = document.getElementById('splashTag');
      if (n) n.textContent = window.BRAND.name;
      if (t) t.textContent = window.BRAND.name_en || window.BRAND.tag_ar;
    } catch (e) {}
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', apply);
  else apply();
})();
