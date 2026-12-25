(function () {
  var WAIT = 5;
  var mask = document.createElement("div");
  mask.id = "notice-mask";
  mask.setAttribute("role", "dialog");
  mask.setAttribute("aria-modal", "true");
  mask.innerHTML =
    '<div class="notice-box">' +
      '<span class="notice-tag">公告</span>' +
      "<h2>这不是我们班的资料</h2>" +
      "<p>这个文件夹里的内容并不是我们班的，只是放在网站上方便查看。请知悉。</p>" +
      '<button id="notice-btn" disabled></button>' +
    "</div>";
  document.body.appendChild(mask);

  var btn = document.getElementById("notice-btn");
  var left = WAIT;
  btn.textContent = "请仔细阅读公告（" + left + "）";
  var timer = setInterval(function () {
    left--;
    if (left <= 0) {
      clearInterval(timer);
      btn.disabled = false;
      btn.textContent = "我知道了";
    } else {
      btn.textContent = "请仔细阅读公告（" + left + "）";
    }
  }, 1000);

  btn.addEventListener("click", function () {
    mask.classList.add("hide");
    setTimeout(function () { mask.remove(); }, 320);
  });
})();
