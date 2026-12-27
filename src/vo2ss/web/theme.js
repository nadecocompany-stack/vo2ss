// Dark or light, before the first picture on the screen. Dark is the look of VO-2SS.
// The choice stays in this browser. It is no secret, so it is not kept with your data.
document.documentElement.dataset.theme = (() => {
  try {
    return localStorage.getItem("theme") === "light" ? "light" : "dark";
  } catch {
    return "dark";
  }
})();
