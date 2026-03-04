chrome.tabs.query({ active: true, currentWindow: true }, function(tabs) {
  var url = tabs[0] && tabs[0].url ? tabs[0].url : "";
  if (url.indexOf("youtube.com/watch") !== -1) {
    document.getElementById("yt-dot").className = "dot dot-green";
    document.getElementById("yt-text").textContent = "YouTube video detected ✓";
  }
});

chrome.runtime.sendMessage({ action: "checkAuth" }, function(response) {
  updateStatus(response && response.success && response.data && response.data.authenticated);
});

function updateStatus(loggedIn) {
  var dot = document.getElementById("swiggy-dot");
  var text = document.getElementById("swiggy-text");
  var btn = document.getElementById("auth-btn");

  if (loggedIn) {
    dot.className = "dot dot-green";
    text.textContent = "Swiggy Instamart — Logged in ✓";
    btn.style.display = "none";
  } else {
    dot.className = "dot dot-yellow";
    text.textContent = "Swiggy Instamart — Not logged in";
    btn.style.display = "block";
    btn.textContent = "🛒 Login to Swiggy Instamart";
    btn.disabled = false;
  }
}

document.getElementById("auth-btn").addEventListener("click", function() {
  var btn = document.getElementById("auth-btn");
  var text = document.getElementById("swiggy-text");
  var dot = document.getElementById("swiggy-dot");

  btn.textContent = "Opening Swiggy login...";
  btn.disabled = true;
  text.textContent = "Swiggy Instamart — Opening login page...";

  chrome.runtime.sendMessage({ action: "loginSwiggy" }, function(response) {
    if (response && response.success) {
      updateStatus(true);
    } else {
      var err = response && response.error ? response.error : "Something went wrong";
      dot.className = "dot dot-red";
      text.textContent = err;
      btn.textContent = "🛒 Try Again";
      btn.disabled = false;
    }
  });
});