/* One placeholder for every image that is missing or fails to load: a grey field
   with a white stack-of-photos mark, filling the size the image was meant to have.
   It replaces the browser's broken-image icon, blank boxes, and the different
   "no preview" states the pages used to draw. */
const PH_ICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 612 612" width="612" height="612"><g fill="none" stroke="#FFFFFF" stroke-width="22" stroke-linejoin="round"><path d="M188 248 L150 258 L196 430 L218 424"/><path d="M228 244 L404 196 L428 244"/></g><rect x="198" y="244" width="270" height="186" rx="10" fill="none" stroke="#FFFFFF" stroke-width="22"/><path d="M220 404 L220 382 L258 318 L300 352 L320 332 L428 404 Z" fill="#FFFFFF"/><circle cx="393" cy="294" r="19" fill="#FFFFFF"/><circle cx="352" cy="242" r="17" fill="#FFFFFF"/></svg>`;
const PH_GREY = "#D2D2D2";
const PH_ICON = "data:image/svg+xml," + encodeURIComponent(PH_ICON_SVG);
/* As an <img> source: the mark on its own grey field, square. */
const PH_IMG = "data:image/svg+xml," + encodeURIComponent(PH_ICON_SVG.replace("<g ", `<rect width="612" height="612" fill="${PH_GREY}"/><g `));
/* CSS for a box that should look like the placeholder, whatever its size: the grey
   field fills it and the mark sits in the middle at a sensible size. */
function phBoxCSS(bg) {
  return `background:${bg || PH_GREY} url("${PH_ICON}") center/min(70%,220px) auto no-repeat`;
}
/* Any <img> in a document that fails to load becomes the placeholder, keeping the
   box it was laid out in (the grey shows behind the mark wherever it is stretched). */
function phWatch(doc) {
  if (!doc || doc.__phWatch) return; doc.__phWatch = true;
  doc.addEventListener("error", e => {
    const im = e.target;
    if (!im || im.tagName !== "IMG" || im.dataset.ph) return;
    im.dataset.ph = "1"; im.classList.add("img-ph");
    im.style.background = `${PH_GREY} url("${PH_ICON}") center/min(70%,220px) auto no-repeat`;
    im.style.objectFit = "cover";
    // A transparent pixel keeps the element's size and lets the background show.
    im.src = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
    // Sized by its container or its CSS it keeps that size; an image that was only
    // ever sized by its own pixels fills its column at a photo's proportions instead.
    requestAnimationFrame(() => {
      if (im.offsetWidth < 40) im.style.width = "100%";
      if (im.offsetHeight < 40) { im.style.height = "auto"; im.style.aspectRatio = im.getAttribute("width") && im.getAttribute("height") ? `${im.getAttribute("width")}/${im.getAttribute("height")}` : "4/3"; }
    });
  }, true);
}
phWatch(document);
