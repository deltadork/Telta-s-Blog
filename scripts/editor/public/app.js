const $ = (selector) => document.querySelector(selector);
const elements = {
  postList: $("#postList"),
  title: $("#title"),
  published: $("#published"),
  category: $("#category"),
  description: $("#description"),
  tags: $("#tags"),
  cover: $("#cover"),
  lang: $("#lang"),
  draft: $("#draft"),
  body: $("#body"),
  workspaceTitle: $("#workspaceTitle"),
  saveState: $("#saveState"),
  saveButton: $("#saveButton"),
  previewButton: $("#previewButton"),
  wordCount: $("#wordCount"),
  mediaDialog: $("#mediaDialog"),
  mediaTitle: $("#mediaTitle"),
  mediaList: $("#mediaList"),
  mediaSearch: $("#mediaSearch"),
  uploadInput: $("#uploadInput"),
  previewFrame: $("#previewFrame"),
  previewNotice: $("#previewNotice"),
  refreshPreviewButton: $("#refreshPreview"),
  markdownTab: $("#markdownTab"),
  previewTab: $("#previewTab"),
  toast: $("#toast"),
};

let activeFile = null;
let isDirty = false;
let mediaMode = "image";
let mediaItems = [];
let previewOrigin = "http://127.0.0.1:4321";
let previewAvailable = false;
let previewMessage = "Checking the live preview…";
let toastTimer;

function today() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[char]);
}

function shortcodeValue(value) {
  return String(value ?? "").replace(/["{}\r\n]/g, " ").trim();
}

function quoteAttribute(value) {
  return `"${shortcodeValue(value)}"`;
}

function showToast(message, isError = false) {
  elements.toast.textContent = message;
  elements.toast.classList.toggle("error", isError);
  elements.toast.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => elements.toast.classList.remove("visible"), 3000);
}

function setDirty(dirty = true) {
  isDirty = dirty;
  elements.saveState.textContent = dirty ? "Unsaved changes" : activeFile ? "All changes saved" : "Not saved yet";
  elements.saveState.classList.toggle("saved", !dirty && Boolean(activeFile));
  elements.saveButton.textContent = dirty ? "Save changes" : "Save post";
}

function updateWordCount() {
  const words = elements.body.value.trim().match(/\S+/g)?.length || 0;
  elements.wordCount.textContent = `${words.toLocaleString()} ${words === 1 ? "word" : "words"}`;
}

function postPath() {
  const slug = activeFile.replace(/\.md$/i, "").split("/").map(encodeURIComponent).join("/");
  return `/posts/${slug}/`;
}

function setEditorTab(tab) {
  const preview = tab === "preview";
  elements.markdownTab.classList.toggle("active", !preview);
  elements.previewTab.classList.toggle("active", preview);
  elements.body.hidden = preview;
  elements.previewFrame.hidden = !(preview && previewAvailable);
  elements.previewNotice.hidden = !(preview && !previewAvailable);
  elements.refreshPreviewButton.hidden = !preview;
  elements.previewNotice.textContent = previewAvailable ? "" : previewMessage;
  if (preview && previewAvailable) refreshPreview();
}

function setFieldValues(post = {}) {
  elements.title.value = post.title || "";
  elements.published.value = post.published || today();
  elements.category.value = post.category || "";
  elements.description.value = post.description || "";
  elements.tags.value = Array.isArray(post.tags) ? post.tags.join(", ") : "";
  elements.cover.value = post.image || "";
  elements.lang.value = post.lang || "";
  elements.draft.checked = post.draft !== false;
  elements.body.value = post.body || "";
  elements.workspaceTitle.textContent = post.title || "New post";
  updateWordCount();
  setDirty(false);
}

async function api(url, options = {}) {
  const response = await fetch(url, options);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}

// Checked every few seconds, so the preview becomes available as soon as the
// Astro server finishes starting, without restarting the editor.
async function loadStatus() {
  try {
    const status = await api("/api/status");
    previewAvailable = status.previewAvailable;
    previewOrigin = status.previewOrigin;
    previewMessage = status.previewMessage || "";
  } catch {
    previewAvailable = false;
    previewMessage = "The editor server is not responding. Close this window and run start-editor.bat again.";
  }
  elements.previewButton.title = previewAvailable ? "Open this post in the local blog preview" : previewMessage;
  elements.previewButton.classList.toggle("is-unavailable", !previewAvailable);
  if (!elements.previewNotice.hidden) elements.previewNotice.textContent = previewAvailable ? "" : previewMessage;
  if (previewAvailable && !elements.previewNotice.hidden) setEditorTab("preview");
}

async function loadPosts() {
  try {
    const posts = await api("/api/posts");
    elements.postList.replaceChildren();
    if (!posts.length) {
      elements.postList.innerHTML = '<div class="empty-state">No posts found.</div>';
      return;
    }
    for (const post of posts) {
      const button = document.createElement("button");
      button.className = `post-item${post.file === activeFile ? " active" : ""}`;
      button.type = "button";
      button.innerHTML = `<strong>${escapeHtml(post.title)}</strong><small><span>${escapeHtml(post.published)}</span>${post.draft ? '<span class="draft-tag">DRAFT</span>' : ""}</small>`;
      button.addEventListener("click", () => openPost(post.file));
      elements.postList.append(button);
    }
  } catch (error) {
    elements.postList.innerHTML = `<div class="empty-state">${escapeHtml(error.message)}</div>`;
  }
}

async function openPost(filename) {
  if (isDirty && !window.confirm("You have unsaved changes. Discard them and open another post?")) return;
  try {
    const post = await api(`/api/post?file=${encodeURIComponent(filename)}`);
    activeFile = post.file;
    setFieldValues(post);
    elements.workspaceTitle.textContent = post.title;
    setEditorTab("markdown");
    await loadPosts();
  } catch (error) {
    showToast(error.message, true);
  }
}

function startNewPost(monthly = false) {
  if (isDirty && !window.confirm("Discard the unsaved changes and start a new post?")) return;
  activeFile = null;
  const now = new Date();
  const monthName = now.toLocaleString(undefined, { month: "long" });
  const template = monthly
    ? "Write your introduction here.\n\n::section[Game title]\n\nWrite your impressions here.\n\n::section[Closing thoughts]\n\nWrite your closing thoughts here.\n"
    : "";
  setFieldValues({
    title: monthly ? `Monthly update — ${monthName} ${now.getFullYear()}` : "",
    published: today(),
    category: monthly ? "Monthly update" : "",
    description: "",
    image: "",
    tags: monthly ? ["Visual Novel"] : [],
    draft: true,
    body: template,
  });
  elements.workspaceTitle.textContent = monthly ? "New monthly update" : "New post";
  setEditorTab("markdown");
  loadPosts();
  elements.title.focus();
  showToast(monthly ? "Monthly update template ready." : "New post ready.");
}

async function savePost() {
  const payload = {
    file: activeFile,
    title: elements.title.value.trim(),
    published: elements.published.value,
    category: elements.category.value.trim(),
    description: elements.description.value.trim(),
    tags: elements.tags.value.split(",").map((tag) => tag.trim()).filter(Boolean),
    image: elements.cover.value.trim(),
    lang: elements.lang.value.trim(),
    draft: elements.draft.checked,
    body: elements.body.value,
  };
  elements.saveButton.disabled = true;
  elements.saveButton.textContent = "Saving…";
  try {
    const result = await api("/api/post", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    activeFile = result.file;
    elements.workspaceTitle.textContent = result.title;
    setDirty(false);
    await loadPosts();
    if (!elements.previewFrame.hidden) refreshPreview();
    showToast(`Saved ${result.file}`);
    return result;
  } catch (error) {
    showToast(error.message, true);
    return null;
  } finally {
    elements.saveButton.disabled = false;
    elements.saveButton.textContent = isDirty ? "Save changes" : "Save post";
  }
}

function refreshPreview() {
  if (!activeFile || !previewAvailable) return;
  elements.previewFrame.src = `${previewOrigin}${postPath()}?editorPreview=${Date.now()}`;
}

async function openPreview() {
  await loadStatus();
  if (!previewAvailable) {
    showToast(previewMessage, true);
    return;
  }
  if (isDirty || !activeFile) {
    const result = await savePost();
    if (!result) return;
  }
  window.open(`${previewOrigin}${postPath()}`, "_blank", "noopener,noreferrer");
}

// Applies an edit to the current selection (or the caret position).
// build(selected) returns the replacement text plus the part to leave selected,
// as offsets into that text. With { lines: true } the selection is widened to
// whole lines first, which is what block-level formatting needs.
// execCommand keeps the edit in the browser's undo history (Ctrl+Z).
function editSelection(build, { lines = false } = {}) {
  const field = elements.body;
  const value = field.value;
  let start = field.selectionStart;
  let end = field.selectionEnd;
  if (lines) {
    start = start === 0 ? 0 : value.lastIndexOf("\n", start - 1) + 1;
    const lineEnd = value.indexOf("\n", end);
    end = lineEnd === -1 ? value.length : lineEnd;
  }
  const selected = value.slice(start, end);
  const { text, from, to } = build(selected);
  field.focus();
  field.setSelectionRange(start, end);
  if (!document.execCommand("insertText", false, text)) {
    field.setRangeText(text, start, end, "end");
  }
  field.setSelectionRange(start + from, start + to);
  field.dispatchEvent(new Event("input", { bubbles: true }));
}

// Plain inline wrapper, e.g. **bold**. Empty selection inserts the placeholder
// and selects it, so typing replaces it immediately.
function wrapInline(before, after, placeholder) {
  return (selected) => {
    const inner = selected || placeholder;
    return { text: `${before}${inner}${after}`, from: before.length, to: before.length + inner.length };
  };
}

// Block wrapper for ":::center" style containers. Content is kept on its own lines.
function wrapBlock(open, close, placeholder) {
  return (selected) => {
    const inner = (selected || placeholder).replace(/^\n+|\n+$/g, "");
    const head = `\n\n${open}\n`;
    return { text: `${head}${inner}\n${close}\n\n`, from: head.length, to: head.length + inner.length };
  };
}

// Adds a prefix to every selected line, e.g. "> " for quotes or "- " for lists.
function prefixLines(prefix, placeholder) {
  return (selected) => {
    const text = (selected || placeholder).split("\n").map((line) => `${prefix}${line}`).join("\n");
    return { text, from: 0, to: text.length };
  };
}

const SECTION_HEAD = "\n\n::section[";

function sectionLabel(value, fallback) {
  return String(value || "").replace(/[\[\]\r\n]+/g, " ").trim() || fallback;
}

function insertSectionHeading(selected, fallback) {
  const label = sectionLabel(selected, fallback);
  return { label, text: `${SECTION_HEAD}${label}]\n\n` };
}

function spoilerText(selected) {
  const inner = String(selected || "Hidden text").replace(/\]/g, "&#93;").replace(/[\r\n]+/g, " ");
  return { text: `:spoiler[${inner}]`, from: ":spoiler[".length, to: ":spoiler[".length + inner.length };
}

function handleToolbar(action) {
  if (action === "section") {
    editSelection((selected) => {
      const { label, text } = insertSectionHeading(selected, "Heading");
      return { text, from: SECTION_HEAD.length, to: SECTION_HEAD.length + label.length };
    }, { lines: true });
  } else if (action === "game") {
    editSelection((selected) => {
      const { label, text } = insertSectionHeading(selected, "Game title");
      const body = `${text}Write your impressions here.\n\n`;
      return { text: body, from: SECTION_HEAD.length, to: SECTION_HEAD.length + label.length };
    }, { lines: true });
  } else if (action === "closing") {
    editSelection(() => {
      const { label, text } = insertSectionHeading("", "Closing thoughts");
      return { text: `${text}Write your closing thoughts here.\n\n`, from: SECTION_HEAD.length, to: SECTION_HEAD.length + label.length };
    });
  } else if (action === "spoiler") {
    editSelection(spoilerText);
  } else if (action === "center") {
    editSelection(wrapBlock(":::center", ":::", "Centered text"), { lines: true });
  } else if (action === "right") {
    editSelection(wrapBlock(":::right", ":::", "Right-aligned text"), { lines: true });
  } else if (action === "image" || action === "spoiler-image" || action === "audio" || action === "video") {
    openMediaPicker(action);
  } else if (action === "bold") {
    editSelection(wrapInline("**", "**", "bold text"));
  } else if (action === "italic") {
    editSelection(wrapInline("*", "*", "italic text"));
  } else if (action === "link") {
    const url = window.prompt("Link address (URL):", "https://");
    if (!url || !url.trim()) return;
    const safeUrl = url.trim().replace(/\s/g, "%20").replace(/\(/g, "%28").replace(/\)/g, "%29");
    editSelection((selected) => {
      const label = String(selected || "link text").replace(/[\r\n\[\]]+/g, " ");
      return { text: `[${label}](${safeUrl})`, from: 1, to: 1 + label.length };
    });
  } else if (action === "quote") {
    editSelection(prefixLines("> ", "Quoted text"), { lines: true });
  } else if (action === "list") {
    editSelection(prefixLines("- ", "List item"), { lines: true });
  }
}

function openMediaPicker(mode) {
  mediaMode = mode;
  const titles = {
    cover: "Choose a cover image",
    image: "Insert an image",
    "spoiler-image": "Insert a spoiler image",
    audio: "Insert an audio file",
    video: "Insert a video file",
  };
  elements.mediaTitle.textContent = titles[mode] || "Choose media";
  elements.mediaSearch.value = "";
  elements.uploadInput.value = "";
  elements.uploadInput.accept = mode === "audio" ? "audio/*" : mode === "video" ? "video/*" : mode === "cover" || mode === "image" || mode === "spoiler-image" ? "image/*" : "image/*,audio/*,video/*";
  elements.mediaDialog.showModal();
  loadMedia();
}

function mediaMatchesMode(item) {
  if (mediaMode === "audio") return item.kind === "audio";
  if (mediaMode === "video") return item.kind === "video";
  return item.kind === "image";
}

function renderMedia() {
  const query = elements.mediaSearch.value.trim().toLowerCase();
  const items = mediaItems.filter((item) => mediaMatchesMode(item) && `${item.name} ${item.file}`.toLowerCase().includes(query));
  elements.mediaList.replaceChildren();
  if (!items.length) {
    elements.mediaList.innerHTML = '<div class="empty-state">No matching files. Upload one to get started.</div>';
    return;
  }
  for (const item of items) {
    const button = document.createElement("button");
    button.className = "media-card";
    button.type = "button";
    const thumb = item.kind === "image"
      ? `<div class="media-thumb"><img src="${escapeHtml(item.src)}" loading="lazy" alt=""></div>`
      : `<div class="media-thumb">${item.kind === "audio" ? "♫" : "▷"}</div>`;
    button.innerHTML = `${thumb}<strong>${escapeHtml(item.name)}</strong><small>${escapeHtml(item.file)}</small>`;
    button.addEventListener("click", () => chooseMedia(item));
    elements.mediaList.append(button);
  }
}

async function loadMedia() {
  elements.mediaList.innerHTML = '<div class="empty-state">Loading media…</div>';
  try {
    mediaItems = await api("/api/media");
    renderMedia();
  } catch (error) {
    elements.mediaList.innerHTML = `<div class="empty-state">${escapeHtml(error.message)}</div>`;
  }
}

function addMediaShortcode(item, optimized = {}) {
  const src = item.src;
  if (mediaMode === "cover") {
    elements.cover.value = src;
    elements.cover.dispatchEvent(new Event("input", { bubbles: true }));
    elements.mediaDialog.close();
    showToast("Cover image selected.");
    return;
  }
  if (mediaMode === "image" || mediaMode === "spoiler-image") {
    const caption = window.prompt(mediaMode === "spoiler-image" ? "Caption / reveal instruction:" : "Image caption (optional):", mediaMode === "spoiler-image" ? "Click to reveal spoiler" : "");
    const alt = window.prompt("Alt text (brief image description):", caption || "");
    const attrs = [`src=${quoteAttribute(src)}`, 'width="500"', `alt=${quoteAttribute(alt || caption || "")}`];
    if (caption) attrs.push(`caption=${quoteAttribute(caption)}`);
    if (optimized.srcset) attrs.push(`srcset=${quoteAttribute(optimized.srcset)}`);
    if (optimized.sizes) attrs.push(`sizes=${quoteAttribute(optimized.sizes)}`);
    insertBlock(`::${mediaMode === "spoiler-image" ? "nsfw" : "img"}{${attrs.join(" ")}}`);
  } else if (mediaMode === "audio") {
    const caption = window.prompt("Audio caption (optional):", "");
    const attrs = [`src=${quoteAttribute(src)}`];
    if (caption) attrs.push(`caption=${quoteAttribute(caption)}`);
    insertBlock(`::audio{${attrs.join(" ")}}`);
  } else if (mediaMode === "video") {
    const poster = window.prompt("Poster image path (optional, e.g. /files/editor/poster.webp):", "");
    const caption = window.prompt("Video caption (optional):", "");
    const attrs = [`src=${quoteAttribute(src)}`, 'width="800"'];
    if (poster) attrs.push(`poster=${quoteAttribute(poster)}`);
    if (caption) attrs.push(`caption=${quoteAttribute(caption)}`);
    insertBlock(`::video{${attrs.join(" ")}}`);
  }
  elements.mediaDialog.close();
}

// Media shortcodes sit on their own paragraph so the blog renders them as blocks.
function insertBlock(text) {
  editSelection((selected) => {
    const head = "\n\n";
    return { text: `${head}${text}\n\n`, from: head.length, to: head.length + text.length };
  });
}

async function chooseMedia(item, optimized = {}) {
  addMediaShortcode(item, optimized);
}

async function uploadSelectedFile(file) {
  if (!file) return;
  const name = encodeURIComponent(file.name);
  showToast(`Uploading ${file.name}…`);
  elements.uploadInput.disabled = true;
  try {
    const result = await api(`/api/upload?name=${name}`, {
      method: "POST",
      headers: { "content-type": file.type || "application/octet-stream" },
      body: file,
    });
    const item = { name: result.file, file: `editor/${result.file}`, src: result.src, kind: result.kind };
    chooseMedia(item, result);
    showToast(`Uploaded ${result.file}`);
    await loadMedia();
  } catch (error) {
    showToast(error.message, true);
  } finally {
    elements.uploadInput.disabled = false;
    elements.uploadInput.value = "";
  }
}

for (const field of [elements.title, elements.published, elements.category, elements.description, elements.tags, elements.cover, elements.lang, elements.draft, elements.body]) {
  field.addEventListener("input", () => {
    setDirty(true);
    if (field === elements.body) updateWordCount();
    if (field === elements.title) elements.workspaceTitle.textContent = field.value || "New post";
  });
  field.addEventListener("change", () => setDirty(true));
}

document.querySelectorAll("[data-action]").forEach((button) => {
  button.addEventListener("click", () => handleToolbar(button.dataset.action));
});

$("#newPostButton").addEventListener("click", () => startNewPost(false));
$("#monthlyButton").addEventListener("click", () => startNewPost(true));
$("#saveButton").addEventListener("click", savePost);
$("#previewButton").addEventListener("click", openPreview);
$("#refreshPosts").addEventListener("click", loadPosts);
$("#chooseCover").addEventListener("click", () => openMediaPicker("cover"));
$("#clearCover").addEventListener("click", () => { elements.cover.value = ""; setDirty(true); });
$("#closeMedia").addEventListener("click", () => elements.mediaDialog.close());
elements.mediaSearch.addEventListener("input", renderMedia);
elements.uploadInput.addEventListener("change", (event) => uploadSelectedFile(event.target.files?.[0]));
elements.markdownTab.addEventListener("click", () => setEditorTab("markdown"));
elements.previewTab.addEventListener("click", async () => {
  if (!activeFile) {
    showToast("Save the post first, then its preview will show here.", true);
    return;
  }
  if (isDirty) {
    const result = await savePost();
    if (!result) return;
  }
  await loadStatus();
  setEditorTab("preview");
});
elements.refreshPreviewButton.addEventListener("click", async () => {
  await loadStatus();
  refreshPreview();
});

elements.body.addEventListener("keydown", (event) => {
  if (!(event.ctrlKey || event.metaKey)) return;
  const key = event.key.toLowerCase();
  if (key === "b") { event.preventDefault(); handleToolbar("bold"); }
  if (key === "i") { event.preventDefault(); handleToolbar("italic"); }
});

document.addEventListener("keydown", async (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
    event.preventDefault();
    await savePost();
  }
});

window.addEventListener("beforeunload", (event) => {
  if (!isDirty) return;
  event.preventDefault();
  event.returnValue = "";
});

async function init() {
  await loadStatus();
  setInterval(loadStatus, 3000);
  await loadPosts();
  setFieldValues({ published: today(), draft: true, body: "" });
}

init();
