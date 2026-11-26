document.addEventListener("DOMContentLoaded", () => {
  const loginForm = document.getElementById("login-form");
  const errorMessage = document.getElementById("error-message");
  const dev = window.PnlDevice;

  // User name: asked at every sign-in, prefilled with the last one used on this device.
  // Device name: asked once per device; afterwards shown as a line with a "change" button.
  const staffInput = document.getElementById("staff-name");
  const deviceInput = document.getElementById("device-name");
  const deviceGroup = document.getElementById("device-name-group");
  const deviceLine = document.getElementById("device-line");
  const deviceLineName = document.getElementById("device-line-name");
  const deviceRename = document.getElementById("device-rename");

  const showDeviceInput = (show) => {
    if (deviceGroup) deviceGroup.hidden = !show;
    if (deviceLine) deviceLine.hidden = show;
    if (deviceInput) deviceInput.required = show;
  };

  if (dev) {
    if (staffInput) staffInput.value = dev.staff();
    const currentDevice = dev.name();
    if (deviceInput) deviceInput.value = currentDevice;
    if (deviceLineName) deviceLineName.textContent = currentDevice;
    showDeviceInput(!currentDevice);
  }
  if (deviceRename) {
    deviceRename.addEventListener("click", () => {
      showDeviceInput(true);
      if (deviceInput) {
        deviceInput.focus();
        deviceInput.select();
      }
    });
  }

  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    errorMessage.textContent = "";
    const email = document.getElementById("email").value;
    const password = document.getElementById("password").value;

    const staff = dev ? dev.cleanName(staffInput ? staffInput.value : "") : "";
    const deviceName = dev ? dev.cleanName(deviceInput ? deviceInput.value : "") : "";
    if (dev && !staff) {
      errorMessage.textContent = "Please type your name.";
      if (staffInput) staffInput.focus();
      return;
    }
    if (dev && !deviceName) {
      errorMessage.textContent = "Please give this device a name.";
      showDeviceInput(true);
      if (deviceInput) deviceInput.focus();
      return;
    }

    try {
      const { data, error } = await window.supabaseClient.auth.signInWithPassword({ email, password });
      if (error) {
        // Display Supabase auth error message
        errorMessage.textContent = error.message;
      } else {
        if (dev) {
          dev.setStaff(staff);
          dev.setName(deviceName);
        }
        // On successful login, store login timestamp and redirect
        localStorage.setItem("lastLogin", Date.now().toString());
        window.location.href = "panel.html";
      }
    } catch (err) {
      console.error(err);
      errorMessage.textContent = "An unexpected error occurred.";
    }
  });
});
