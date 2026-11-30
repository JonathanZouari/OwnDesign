// Room photo preview: the chosen file is shown locally and never uploaded.
import { $ } from "../ui.js";

const image = $("#photo");

$("#photo-file").addEventListener("change", (event) => {
  const file = event.target.files[0];
  if (!file) return;
  URL.revokeObjectURL(image.src);
  $("#photo-error").textContent = "";
  image.src = URL.createObjectURL(file);
  image.hidden = false;
});

image.addEventListener("error", () => {
  image.hidden = true;
  $("#photo-error").textContent = "This file could not be read as an image.";
});
