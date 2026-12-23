/**
 * IINA Clickable Subtitles Plugin
 * Makes subtitles clickable for language learning with macOS Look Up integration
 */

const {
  console,
  core,
  event,
  mpv,
  overlay,
  utils,
} = iina;

// Plugin state
let currentSubtitle = {
  text: "",
  start: 0,
  end: 0,
};

let overlayLoaded = false;
let subtitleStyle = "";

function numberOption(name, fallback, min, max) {
  try {
    const value = mpv.getNumber(name);
    return typeof value === "number" && Number.isFinite(value)
      && value >= min && value <= max ? value : fallback;
  } catch (_) {
    return fallback;
  }
}

function readSubtitleStyle() {
  // mpv text sizes and margins are measured against a 720px reference height.
  const size = numberOption("sub-font-size", 38, 1, 200);
  const scale = numberOption("sub-scale", 1, 0.01, 10);
  const margin = numberOption("sub-margin-y", 34, 0, 720);
  const pos = numberOption("sub-pos", 100, 0, 150);
  let family = "system-ui, sans-serif";
  try {
    const font = mpv.getString("sub-font");
    if (typeof font === "string" && font.trim() && !/[<>;{}\x00-\x1f]/.test(font)) {
      const generic = ["sans-serif", "serif", "monospace", "system-ui"];
      family = generic.includes(font) ? font : JSON.stringify(font) + ", system-ui, sans-serif";
    }
  } catch (_) {}
  let weight = 500;
  try {
    if (mpv.getFlag("sub-bold")) weight = 700;
  } catch (_) {}
  const sizeVH = Math.min(20, Math.max(0.5, size * scale / 7.2));
  const bottom = Math.min(90, Math.max(0, 100 - pos + margin / 7.2));
  return "--subtitle-size:" + sizeVH.toFixed(3) + "vh;--subtitle-bottom:" + bottom.toFixed(3) +
    "%;--subtitle-font:" + family + ";--subtitle-weight:" + weight + ";";
}

function refreshSubtitleStyle() {
  const next = readSubtitleStyle();
  if (next !== subtitleStyle) {
    subtitleStyle = next;
    sendSubtitleToOverlay();
  }
}

/**
 * Initialize the plugin
 */
function init() {
  console.log("Clickable Subtitles Plugin: Starting...");

  // Wait for window to load before setting up overlay
  event.on("iina.window-loaded", () => {
    console.log("Clickable Subtitles Plugin: Window loaded");
    core.osd("Clickable Subtitles Plugin: Loaded");
    setupOverlay();
    setupSubtitleTracking();
  });

  console.log("Clickable Subtitles Plugin: Initialized");
}

/**
 * Set up overlay for clickable subtitles
 */
function setupOverlay() {
  console.log("Clickable Subtitles Plugin: Setting up overlay");

  try {
    // Use simpleMode since loadFile JavaScript doesn't execute
    overlay.simpleMode();
    console.log("Clickable Subtitles Plugin: Using simpleMode");

    // Set up subtitle styling
    overlay.setStyle(`
      * {
        margin: 0;
        padding: 0;
        box-sizing: border-box;
      }

      body {
        width: 100%;
        height: 100vh;
        overflow: hidden;
        background: transparent;
        font-family: system-ui, sans-serif;
        -webkit-font-smoothing: antialiased;
      }

      #subtitle-container {
        position: absolute;
        bottom: var(--subtitle-bottom, 4.72%);
        left: 0;
        right: 0;
        display: flex;
        justify-content: center;
        align-items: center;
        pointer-events: none;
      }

      #subtitle-text {
        font-size: var(--subtitle-size, 5.28vh);
        font-family: var(--subtitle-font, system-ui, sans-serif);
        font-weight: var(--subtitle-weight, 500);
        color: white;
        text-align: center;
        padding: 0 0.35em;
        max-width: 90%;
        line-height: 1.25;
        white-space: pre-line;
        overflow-wrap: anywhere;
        text-shadow: -0.035em -0.035em 0.025em #000,
                     0.035em -0.035em 0.025em #000,
                     -0.035em 0.035em 0.025em #000,
                     0.035em 0.035em 0.025em #000,
                     0 0.035em 0.09em rgba(0,0,0,0.9);
        user-select: text;
        -webkit-user-select: text;
        cursor: text;
        pointer-events: auto;
        transition: opacity 0.2s ease-in-out;
      }

      #subtitle-text:empty {
        display: none;
      }
    `);

    // Set up initial content
    overlay.setContent(`
      <div id="subtitle-container">
        <div id="subtitle-text" data-clickable></div>
      </div>
    `);

    console.log("Clickable Subtitles Plugin: Style and content set");

    // Enable clickable mode for text selection
    overlay.setClickable(true);
    console.log("Clickable Subtitles Plugin: Clickable mode enabled");

    // Show the overlay
    overlay.show();
    console.log("Clickable Subtitles Plugin: Overlay shown");

    overlayLoaded = true;
    refreshSubtitleStyle();

    // Hide native IINA subtitles since we're showing them in the overlay
    try {
      mpv.set("sub-visibility", false);
      console.log("Clickable Subtitles Plugin: Native subtitles hidden");
    } catch (error) {
      console.log(`Clickable Subtitles Plugin: Error hiding native subtitles: ${error}`);
    }

    core.osd("Clickable Subtitles: Ready!");

  } catch (error) {
    console.log(`Clickable Subtitles Plugin: Error setting up overlay: ${error}`);
    core.osd(`Overlay Error: ${error}`);
  }
}

/**
 * Set up subtitle tracking
 */
function setupSubtitleTracking() {
  console.log("Clickable Subtitles Plugin: Setting up subtitle tracking");

  // Listen for file loaded events
  event.on("iina.file-loaded", () => {
    console.log("Clickable Subtitles Plugin: File loaded");
    core.osd("Clickable Subtitles: File loaded, checking subtitles...");
    checkSubtitleTracks();
  });

  // Try multiple approaches to detect subtitle changes

  // Approach 1: Event listener (might not work for sub-text)
  event.on("mpv.sub-text.changed", () => {
    console.log("Clickable Subtitles Plugin: sub-text.changed event fired");
    updateSubtitleData();
  });

  // Approach 2: Poll subtitle text periodically
  setInterval(() => {
    updateSubtitleData();
  }, 100); // Check every 100ms

  // Only replace the overlay when a subtitle appearance setting changes.
  setInterval(refreshSubtitleStyle, 750);

  // Also check on subtitle track changes
  event.on("mpv.sid.changed", () => {
    console.log("Clickable Subtitles Plugin: Subtitle track changed");
    checkSubtitleTracks();
    updateSubtitleData();
  });

  console.log("Clickable Subtitles Plugin: Event listeners registered + polling started");
}

/**
 * Check available subtitle tracks
 */
function checkSubtitleTracks() {
  try {
    const tracks = core.subtitle.tracks;
    console.log(`Clickable Subtitles Plugin: Found ${tracks.length} subtitle tracks`);

    tracks.forEach((track, index) => {
      console.log(`  Track ${index}: ${track.formattedTitle} (lang: ${track.lang || 'unknown'})`);
    });

    // Check if subtitles are visible
    const subVisible = mpv.getFlag("sub-visibility");
    console.log(`Clickable Subtitles Plugin: Subtitles visible: ${subVisible}`);

  } catch (error) {
    console.log(`Clickable Subtitles Plugin: Error checking subtitle tracks: ${error}`);
  }
}

/**
 * Update current subtitle data from mpv
 */
function updateSubtitleData() {
  try {
    // Get current subtitle text
    const subText = mpv.getString("sub-text");

    // Only process if subtitle text has changed
    if (subText === currentSubtitle.text) {
      return;
    }

    // Get subtitle timing
    const subStart = mpv.getNumber("sub-start");
    const subEnd = mpv.getNumber("sub-end");

    // Update state
    currentSubtitle = {
      text: subText,
      start: subStart,
      end: subEnd,
    };

    // Log subtitle data for debugging
    if (subText && subText.trim().length > 0) {
      console.log(`Clickable Subtitles Plugin: Subtitle update`);
      console.log(`  Text: "${subText}"`);
      console.log(`  Start: ${subStart.toFixed(3)}s`);
      console.log(`  End: ${subEnd.toFixed(3)}s`);
      console.log(`  Duration: ${(subEnd - subStart).toFixed(3)}s`);
    }

    // Send subtitle data to overlay
    sendSubtitleToOverlay();

  } catch (error) {
    console.log(`Clickable Subtitles Plugin: Error updating subtitle data: ${error}`);
  }
}

/**
 * Send current subtitle to overlay
 */
function sendSubtitleToOverlay() {
  if (!overlayLoaded) {
    // Overlay not ready yet
    return;
  }

  try {
    // Update overlay content with current subtitle text
    // Using simpleMode, so we update via setContent instead of postMessage
    const style = escapeHTML(subtitleStyle);
    const subtitleHTML = currentSubtitle.text && currentSubtitle.text.trim().length > 0
      ? `<div id="subtitle-container" style="${style}">
           <div id="subtitle-text" data-clickable>${escapeHTML(currentSubtitle.text)}</div>
         </div>`
      : `<div id="subtitle-container" style="${style}">
           <div id="subtitle-text" data-clickable></div>
         </div>`;

    overlay.setContent(subtitleHTML);
  } catch (error) {
    console.log(`Clickable Subtitles Plugin: Error sending subtitle to overlay: ${error}`);
  }
}

/**
 * Escape HTML to prevent injection
 */
function escapeHTML(text) {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

/**
 * Get current subtitle data (for external access)
 */
function getCurrentSubtitle() {
  return currentSubtitle;
}

// Start the plugin
init();
