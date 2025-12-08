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

      html, body {
        width: 100%;
        height: 100%;
      }

      body {
        overflow: hidden;
        background: transparent;
        font-family: -apple-system, BlinkMacSystemFont, system-ui,
                     "SF Pro Text", "SF Pro Display",
                     "Segoe UI", Roboto, sans-serif;
        -webkit-font-smoothing: antialiased;
        text-rendering: optimizeLegibility;
      }

      #subtitle-container {
        position: absolute;
        left: 0;
        right: 0;
        bottom: 15%;
        display: flex;
        justify-content: center;
        pointer-events: none;
      }

      #subtitle-text {
        pointer-events: auto;
        max-width: 90%;
        text-align: center;

        font-size: 5vh;
        line-height: 1.35;
        font-weight: 500;

        /* colors */
        color: #ffffff;
        background: rgba(0, 0, 0, 0.55);
        padding: 8px 16px;
        border-radius: 10px;

        /* subtle outline + shadow */
        text-shadow:
          0 0 2px rgba(0, 0, 0, 0.8),
          0 1px 3px rgba(0, 0, 0, 0.9);
        -webkit-text-stroke: 0.2px rgba(0, 0, 0, 0.7);

        user-select: text;
        -webkit-user-select: text;
        cursor: text;

        transition: opacity 0.15s ease-out;
      }

          /* Medium-small windows: increase font, reduce stroke */
      @media (max-height: 600px) {
        #subtitle-text {
          font-size: 6vh;
        }
      }

          /* Small windows: increase font more, lighter stroke */
      @media (max-height: 400px) {
        #subtitle-text {
          font-size: 7vh;
        }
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
    const subtitleHTML = currentSubtitle.text && currentSubtitle.text.trim().length > 0
      ? `<div id="subtitle-container">
           <div id="subtitle-text" data-clickable>${escapeHTML(currentSubtitle.text)}</div>
         </div>`
      : `<div id="subtitle-container">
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
    .replace(/'/g, '&#039;')
    .replace(/(?:\r\n|\r|\n)/g, '<br/>');
}

/**
 * Get current subtitle data (for external access)
 */
function getCurrentSubtitle() {
  return currentSubtitle;
}

// Start the plugin
init();