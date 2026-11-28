// Runs before the page is drawn, so a dark-mode user never sees a white flash.
// A separate file (not inline) because the site's security policy only allows scripts from itself.
;(function () {
  try {
    var pref = localStorage.getItem('numpy-theme')
    var dark = pref === 'dark' || (pref !== 'light' && window.matchMedia('(prefers-color-scheme: dark)').matches)
    if (dark) {
      document.documentElement.classList.add('dark')
      document.documentElement.style.colorScheme = 'dark'
      var m = document.querySelector('meta[name="theme-color"]')
      if (m) m.setAttribute('content', '#12112B')
    }
  } catch (e) {}
})()
