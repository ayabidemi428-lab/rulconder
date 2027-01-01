/* RSEEN integrated behavior */
(function () {
  "use strict";

  const SUPABASE_URL = "https://mwqqvkrbbwedavmajgyx.supabase.co";
  const SUPABASE_KEY = "sb_publishable_MzvT25ngpj7oU-MybUO1bw_fGskjaR-";

  window.RSEEN_AFRICAN_NATIONALITY_OPTIONS = "<option value=\"Algeria\">Algeria</option><option value=\"Angola\">Angola</option><option value=\"Benin\">Benin</option><option value=\"Botswana\">Botswana</option><option value=\"Burkina Faso\">Burkina Faso</option><option value=\"Burundi\">Burundi</option><option value=\"Cabo Verde\">Cabo Verde</option><option value=\"Cameroon\">Cameroon</option><option value=\"Central African Republic\">Central African Republic</option><option value=\"Chad\">Chad</option><option value=\"Comoros\">Comoros</option><option value=\"Republic of the Congo\">Republic of the Congo</option><option value=\"Democratic Republic of the Congo\">Democratic Republic of the Congo</option><option value=\"Côte d’Ivoire\">Côte d’Ivoire</option><option value=\"Djibouti\">Djibouti</option><option value=\"Egypt\">Egypt</option><option value=\"Equatorial Guinea\">Equatorial Guinea</option><option value=\"Eritrea\">Eritrea</option><option value=\"Eswatini\">Eswatini</option><option value=\"Ethiopia\">Ethiopia</option><option value=\"Gabon\">Gabon</option><option value=\"The Gambia\">The Gambia</option><option value=\"Ghana\">Ghana</option><option value=\"Guinea\">Guinea</option><option value=\"Guinea-Bissau\">Guinea-Bissau</option><option value=\"Kenya\">Kenya</option><option value=\"Lesotho\">Lesotho</option><option value=\"Liberia\">Liberia</option><option value=\"Libya\">Libya</option><option value=\"Madagascar\">Madagascar</option><option value=\"Malawi\">Malawi</option><option value=\"Mali\">Mali</option><option value=\"Mauritania\">Mauritania</option><option value=\"Mauritius\">Mauritius</option><option value=\"Morocco\">Morocco</option><option value=\"Mozambique\">Mozambique</option><option value=\"Namibia\">Namibia</option><option value=\"Niger\">Niger</option><option value=\"Nigeria\">Nigeria</option><option value=\"Rwanda\">Rwanda</option><option value=\"São Tomé and Príncipe\">São Tomé and Príncipe</option><option value=\"Senegal\">Senegal</option><option value=\"Seychelles\">Seychelles</option><option value=\"Sierra Leone\">Sierra Leone</option><option value=\"Somalia\">Somalia</option><option value=\"South Africa\">South Africa</option><option value=\"South Sudan\">South Sudan</option><option value=\"Sudan\">Sudan</option><option value=\"Tanzania\">Tanzania</option><option value=\"Togo\">Togo</option><option value=\"Tunisia\">Tunisia</option><option value=\"Uganda\">Uganda</option><option value=\"Zambia\">Zambia</option><option value=\"Zimbabwe\">Zimbabwe</option>";
  const supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

  // Local recovery layer for CBT answers. Supabase remains the authoritative record;
  // IndexedDB protects answers on the device when connectivity is interrupted.
  const RSEEN_DRAFT_DB = "rseen-cbt-recovery-v1";
  function openRseenDraftDb() {
    return new Promise((resolve, reject) => {
      if (!("indexedDB" in window)) return reject(new Error("IndexedDB unavailable"));
      const request = indexedDB.open(RSEEN_DRAFT_DB, 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains("drafts")) db.createObjectStore("drafts", { keyPath: "key" });
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error("Could not open local recovery storage"));
    });
  }
  async function rseenDraftIdentity(activityId) {
    const { data } = await supabaseClient.auth.getSession();
    const userId = data?.session?.user?.id || "signed-out";
    return userId + "::" + String(activityId);
  }
  async function saveRseenLocalDraft(activityId, response) {
    const key = await rseenDraftIdentity(activityId);
    const record = { key, activityId: String(activityId), response, savedAt: Date.now() };
    try {
      const db = await openRseenDraftDb();
      await new Promise((resolve, reject) => {
        const tx = db.transaction("drafts", "readwrite");
        tx.objectStore("drafts").put(record);
        tx.oncomplete = resolve; tx.onerror = () => reject(tx.error);
      });
      db.close();
    } catch (error) {
      try { localStorage.setItem("rseen-cbt-draft:" + key, JSON.stringify(record)); }
      catch (fallbackError) { console.warn("RSEEN local answer recovery is unavailable:", fallbackError); }
    }
  }
  async function getRseenLocalDraft(activityId) {
    const key = await rseenDraftIdentity(activityId);
    try {
      const db = await openRseenDraftDb();
      const record = await new Promise((resolve, reject) => {
        const tx = db.transaction("drafts", "readonly");
        const request = tx.objectStore("drafts").get(key);
        request.onsuccess = () => resolve(request.result || null);
        request.onerror = () => reject(request.error);
      });
      db.close();
      if (record) return record;
    } catch (error) { /* Try the small localStorage fallback below. */ }
    try { return JSON.parse(localStorage.getItem("rseen-cbt-draft:" + key) || "null"); }
    catch (error) { return null; }
  }
  async function deleteRseenLocalDraft(activityId) {
    const key = await rseenDraftIdentity(activityId);
    try {
      const db = await openRseenDraftDb();
      await new Promise((resolve, reject) => {
        const tx = db.transaction("drafts", "readwrite");
        tx.objectStore("drafts").delete(key);
        tx.oncomplete = resolve; tx.onerror = () => reject(tx.error);
      });
      db.close();
    } catch (error) { /* localStorage fallback below */ }
    try { localStorage.removeItem("rseen-cbt-draft:" + key); } catch (error) {}
  }

  async function recordSecurityEvent(eventType) {
    try {
      const { error } = await supabaseClient.rpc("record_rseen_security_event", { p_event_type: eventType });
      if (error) console.warn("RSEEN security event could not be recorded:", error.message);
    } catch (error) {
      console.warn("RSEEN security event could not be recorded:", error?.message || error);
    }
  }


  if(!document.getElementById("rseen-assessment-security-styles")){
    const style=document.createElement("style");style.id="rseen-assessment-security-styles";
    style.textContent=".rseen-secure-assessment{position:relative;overflow:hidden;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}.rseen-secure-assessment input,.rseen-secure-assessment textarea{user-select:text;-webkit-user-select:text}.rseen-secure-assessment .rseen-assessment-watermark{position:sticky;bottom:4px;z-index:2;pointer-events:none;text-align:center;font-size:11px;letter-spacing:1px;color:rgba(50,70,90,.38);padding:8px;background:rgba(255,255,255,.72)}.rseen-question-step{margin:12px 0;padding:16px;border-radius:12px}.rseen-question-navigation{display:grid;gap:12px;margin:14px 0}.rseen-question-progress{font-weight:700}.rseen-question-number-grid{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:7px}.rseen-question-number{min-height:38px;border:1px solid #cbd5e1;border-radius:8px;background:#fff;color:#243447}.rseen-question-number.is-current{background:#173f6b;color:#fff;border-color:#173f6b}.rseen-question-number.is-answered:not(.is-current){border-color:#198754;background:#eaf7ef}.rseen-question-controls{display:flex;justify-content:space-between;gap:10px}.rseen-question-controls button{min-width:110px} .rseen-question-number{background:#fff!important;color:#087a49!important;border:1px solid #b8d9c5!important;font-weight:800} .rseen-question-number.is-current{background:#087a49!important;color:#fff!important;border-color:#087a49!important} .rseen-question-number.is-answered:not(.is-current){background:#eaf6ee!important;color:#087a49!important;border-color:#087a49!important} .rseen-question-number.is-flagged{box-shadow:inset 0 -3px 0 #d7aa50} .rseen-question-step{background:#fff;border:1px solid #dce9e0;border-radius:18px;box-shadow:0 8px 24px rgba(6,75,50,.06)} .rseen-question-prompt{font-size:1.08rem;line-height:1.65;font-weight:650;color:#183c2c;margin:14px 0 20px} .rseen-option-list{display:grid;gap:11px} .rseen-jamb-option{display:flex;align-items:center;gap:12px;width:100%;min-height:56px;padding:12px 15px;text-align:left;border:1.5px solid #d8e7dd;border-radius:13px;background:#fff;color:#244b36;transition:background .15s,border-color .15s,transform .15s} .rseen-jamb-option.is-selected{background:#eaf6ee!important;border-color:#087a49!important;color:#075b38!important;box-shadow:0 0 0 2px rgba(8,122,73,.10)} .rseen-option-letter{display:grid;place-items:center;flex:0 0 32px;height:32px;border-radius:10px;background:#f0f5f1;color:#087a49;font-weight:800} .rseen-jamb-option.is-selected .rseen-option-letter{background:#087a49;color:#fff} .rseen-exam-toolbar{padding:16px;border:1px solid #dce9e0;border-radius:16px;background:linear-gradient(135deg,#f3faf5,#fff)} .rseen-exam-progress-track{height:8px;overflow:hidden;border-radius:20px;background:#e3eee7;margin:12px 0} .rseen-exam-progress-track span{display:block;height:100%;background:#087a49;border-radius:20px;transition:width .2s} .rseen-question-navigation{padding:14px;border:1px solid #dce9e0;border-radius:16px;background:#fbfdfb} .rseen-question-number-grid{grid-template-columns:repeat(auto-fit,minmax(42px,1fr))} .rseen-question-number{min-height:42px;border-radius:11px} .rseen-attempt-review{padding:18px;border:1px solid #dce9e0;border-radius:16px;background:#fff} .rseen-review-list{display:grid;gap:8px;margin:14px 0} .rseen-review-row{display:flex;justify-content:space-between;gap:12px;padding:12px;border:1px solid #dce9e0;border-radius:11px;background:#fff;color:#214632;text-align:left} .rseen-review-row:focus-visible,.rseen-jamb-option:focus-visible,.rseen-question-number:focus-visible{outline:3px solid rgba(8,122,73,.25);outline-offset:2px} @media(max-width:600px){.rseen-question-controls{position:static;background:transparent;padding:0;z-index:auto}.rseen-question-controls button{min-width:0;flex:1}.rseen-question-number-grid{grid-template-columns:repeat(5,minmax(0,1fr))}.rseen-question-step{padding:13px}.rseen-jamb-option{min-height:54px}}";
    document.head.append(style);
  if(!document.getElementById("rseen-gift-results-design")){const visual=document.createElement("style");visual.id="rseen-gift-results-design";visual.textContent=".rseen-gift-hall-title{color:#075b38;font-size:1.45rem;font-weight:900}.rseen-gift-award-card{border:1px solid #ead9a7!important;border-radius:20px!important;background:linear-gradient(145deg,#fffdf6,#fff 58%,#f2f8f3)!important;box-shadow:0 10px 28px rgba(77,61,20,.08)!important;padding:18px!important;margin:14px 0}.rseen-gift-award-card:before{content:'RSEEN OFFICIAL AWARD';display:inline-flex;background:#087a49;color:#fff;border-radius:999px;padding:5px 10px;font-size:.68rem;font-weight:900;letter-spacing:.09em;margin-bottom:12px}.rseen-gift-winner-name{font-size:1.16rem!important;line-height:1.4!important;color:#174b32!important;font-weight:900!important;overflow-wrap:anywhere}.rseen-class-result-card{border:1px solid #d5e7db!important;border-radius:15px!important;padding:15px!important;margin:10px 0;box-shadow:0 5px 16px rgba(8,90,54,.05)}.rseen-class-result-name{color:#075b38!important;font-weight:850!important;overflow-wrap:anywhere}.rseen-personal-result-card{border:1px solid #cfe3d5!important;border-radius:18px!important;background:linear-gradient(160deg,#fff,#f7fbf8)!important;padding:17px!important}.admin-result-student-identity strong{overflow-wrap:anywhere;line-height:1.45}@media(max-width:600px){.rseen-gift-award-card,.rseen-personal-result-card{padding:14px!important}.rseen-gift-winner-name{font-size:1.05rem!important}}";document.head.append(visual);}
  }

  const PORTALS = {
    student: {
      label: "Student Portal",
      panels: [
        { id: "overview", label: "Dashboard", title: "Dashboard", content: "Your academic command centre." },
        { id: "profile", label: "My Profile & Student ID", title: "My Profile & Student ID", content: "Your student identity and ID card." },
        { id: "subject-selection", label: "Subject Selection", title: "Subject Selection", content: "Choose exactly eight approved subjects." },
        { id: "my-subjects", label: "My Subjects", title: "My Subjects", content: "Your eight selected subjects and learning progress." },
        { id: "tests", label: "Tests", title: "Tests", content: "Your monthly timed tests." },
        { id: "examinations", label: "Examinations", title: "Examinations", content: "Your monthly timed examinations." },
        { id: "results", label: "Results", title: "My Published Results", content: "View your official published monthly results, category scores, weighted calculations, overall percentage, achievement level and detailed score sheet." },
        { id: "general-results", label: "General Class Results", title: "General Class Results", content: "View published monthly results and class positions for students in your registered class only." },
        { id: "monthly-progress", label: "Monthly Progress Tracker", title: "Monthly Progress Tracker", content: "Track your monthly activities and deadline." },
        { id: "student-leadership", label: "Student Leadership & Elections", title: "Student Leadership & Elections", content: "Apply to serve, explore campaigns, vote, view the election calendar and Student Council, and share leadership feedback." },
        { id: "excos", label: "EXCOS", title: "RSEEN Student EXCOS", content: "Meet the published student executive officers, view their positions, biographies, responsibilities and messages." },
        { id: "leadership-workspace", label: "Leadership Dashboard", title: "My RSEEN Leadership Dashboard", content: "Manage your assigned leadership responsibilities, reports, announcements and official messages." },
        { id: "rewards", label: "Gift & Prize", title: "RSEEN Gift & Prize Hall", content: "View published gifts, prizes, winners and official scores across RSEEN." },
        { id: "certificates", label: "My Certificates", title: "My Certificates", content: "Your published and verifiable certificates." },
        { id: "achievements", label: "My Achievements", title: "My Achievements", content: "Your academic milestones and badges." },
        { id: "announcements", label: "Notifications & Announcements", title: "Notifications & Announcements", content: "Important RSEEN notices, media and voice notes." },
        { id: "celebrations-promotions", label: "Celebrations & Promotions", title: "Celebrations & Promotions", content: "RSEEN celebrations, achievements, campaigns and special promotions." },
        { id: "subscription", label: "Subscription & Payment", title: "Subscription & Payment", content: "Your monthly fee, payment receipts and status." },
        { id: "help", label: "Complaints & Support", title: "Complaints & Support", content: "Send complaints, track tickets and receive administrator replies." },
        { id: "faq", label: "FAQ & Help Centre", title: "FAQ & Help Centre", content: "Read answers to common RSEEN questions." },
        { id: "assessment-rules", label: "Assessment Rules & Marking", title: "Assessment Rules & Marking", content: "Understand assessment requirements, timers, marking and result calculations." },
        { id: "academic-calendar", label: "Academic Calendar", title: "Academic Calendar", content: "View published monthly sessions, assessment dates and deadlines." },
        { id: "result-appeals", label: "Result Appeals & Academic Review", title: "Result Appeals & Academic Review", content: "Request a formal review of a finalized result and track the decision." },
        { id: "settings", label: "Account Settings & Security", title: "Account Settings & Security", content: "Protect and manage your account." },
        { id: "logout", label: "Logout", title: "Logout", content: "Securely sign out of your RSEEN student account." }
      ]
    },
    admin: {
      label: "RSEEN ADMINISTRATION",
      panels: [
        { id: "overview", label: "Dashboard", title: "Dashboard", content: "Your main view of student activity, payments, sessions and platform status." },
        { id: "profile", label: "Admin Profile", title: "Admin Profile", content: "Manage your administrator details and profile picture." },
        { id: "founder-id", label: "Founder ID Card", title: "Official Founder Identity Card", content: "Generate and verify the RSEEN Founder golden identity card." },
        { id: "admin-ids", label: "Administrator ID Cards", title: "Official Administrator Identity Cards", content: "Issue individual green-and-gold identity cards for active RSEEN administrators." },
        { id: "leadership-ids", label: "Leadership ID Cards & Accounts", title: "Leadership ID Cards & Accounts", content: "Generate official leadership IDs, manage activation codes and connect individual leader accounts." },
        { id: "students", label: "Student Management", title: "Student Management", content: "Manage student accounts, profiles, class placement and account status." },
        { id: "question-bank", label: "Assessment Management Centre", title: "Assessment Management Centre", content: "Create, review, approve and publish tests and examinations from the existing question bank." },
        { id: "leadership-management", label: "Leadership Management", title: "RSEEN Leadership Management", content: "Manage appointments, tenure, leadership reports, announcements, meetings and performance." },
        { id: "add-leader", label: "Add Leader", title: "Add a RSEEN Leader", content: "Create and publish an official leadership profile." },
        { id: "edit-leader", label: "Edit Leader", title: "Edit RSEEN Leaders", content: "Update, publish, archive or remove leadership profiles and media." },
        { id: "elections-admin", label: "Elections Management", title: "Annual Elections Management", content: "Create annual elections, manage positions and candidates, and publish verified results." },
        { id: "courses", label: "Courses & Learning Resources", title: "Courses & Learning Resources", content: "Manage course content, study materials and learning resources." },
        { id: "results", label: "Results", title: "Student Results", content: "Review each student’s published performance, overall percentage and level, then send the result notification. Published results are locked." },
        { id: "monthly-performance", label: "All Students — Monthly Performance", title: "All Students — Monthly Performance", content: "View every student’s monthly scorecards and download detailed reports." },
        { id: "gift-awards", label: "Gift Awards", title: "Gift Awards", content: "Select monthly winners, assign gifts and record when each award is delivered." },
        { id: "assessment-rules", label: "Assessment Rules & Marking", title: "Assessment Rules & Marking", content: "Review the fixed monthly assessment weights, eight-subject activity requirement, calculation formula and monthly deadline." },
        { id: "academic-calendar", label: "Academic Calendar & Session Management", title: "Academic Calendar & Session Management", content: "Create and manage monthly academic sessions, dates, deadlines and extensions." },
        { id: "result-appeals", label: "Result Appeals & Academic Review", title: "Result Appeals & Academic Review", content: "Review student appeals, document decisions and notify students." },
        { id: "audit-centre", label: "System Activity & Audit Centre", title: "System Activity & Audit Centre", content: "Review traceable system, assessment, payment and administrator activity." },
        { id: "certificates", label: "Certificates", title: "Certificates", content: "Review eligibility, issue certificates and manage verification." },
        { id: "subscription", label: "Payments & Subscriptions", title: "Payments & Subscriptions", content: "Review monthly fees, payment evidence and payment decisions." },
        { id: "sessions", label: "Monthly Sessions", title: "Monthly Sessions", content: "Create and manage the monthly academic cycle and deadlines." },
        { id: "external-exam-preparation", label: "External Exam Preparation", title: "External Exam Preparation", content: "Manage preparation resources for WAEC, NECO, JAMB, BECE and other examinations." },
        { id: "announcements", label: "Announcements", title: "Announcements", content: "Publish rich announcements with text, photos, videos and voice notes." },
        { id: "celebrations-promotions", label: "Celebrations & Promotions", title: "Celebrations & Promotions", content: "Publish celebrations, achievements and promotions to student dashboards." },
        { id: "complaints", label: "Complaints & Support", title: "Complaints & Support", content: "Review, prioritise and resolve student support tickets." },
        { id: "faq", label: "FAQ Management", title: "FAQ Management", content: "Publish and maintain the shared RSEEN help centre." },
        { id: "settings", label: "System Settings", title: "System Settings", content: "Manage platform-wide configuration and operational settings." }
      ]
    }
  };

  // Legacy student-only sections are hidden without deleting their existing content or records.
  const STUDENT_HIDDEN_PANEL_IDS = new Set(["learning-centre","learning-resources","external-exam-preparation","leaderboard"]);

  const homeScreen = document.getElementById("home-screen");
  const dashboardShell = document.getElementById("dashboard-shell");
  const sidebarNav = document.getElementById("sidebar-nav");
  const sidebarPortal = document.getElementById("sidebar-portal");
  const panelTitle = document.getElementById("panel-title");
  const panelContent = document.getElementById("panel-content");
  const userEmail = document.getElementById("user-email");
  const signoutBtn = document.getElementById("signout-btn");
  const footerYear = document.getElementById("footer-year");

  let currentPortal = null;
  let userData = null;
  let deferredInstallPrompt = null;
  let activeStudentPanel = null;
  let studentPanelSyncBusy = false;
  let lastStudentPanelSync = 0;
  let activeAssessmentInProgress = false;

  function studentPanelHasUnsavedEdits() {
    if (!panelContent) return false;
    if (panelContent.querySelector(".assessment-countdown")) return true;
    const active = document.activeElement;
    if (active && panelContent.contains(active) &&
        /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName)) return true;
    // Preserve drafts and form edits; ordinary search/filter inputs no longer block sync
    // unless the student is actively using them or has changed a value.
    return Array.from(panelContent.querySelectorAll("input,textarea,select")).some(control => {
      if (control.type === "file") return !!control.files?.length;
      if (control.type === "checkbox" || control.type === "radio") return control.checked !== control.defaultChecked;
      if (control.tagName === "SELECT") return Array.from(control.options).some(option => option.selected !== option.defaultSelected);
      return control.value !== control.defaultValue;
    });
  }

  async function syncOpenStudentPanel(force = false) {
    if (activeAssessmentInProgress || currentPortal !== PORTALS.student || !activeStudentPanel || studentPanelSyncBusy || document.visibilityState !== "visible") return;
    const now = Date.now();
    if (!force && now - lastStudentPanelSync < 14000) return;
    // Never replace a panel while a student is typing, editing a form, or completing an assessment.
    if (studentPanelHasUnsavedEdits()) return;
    studentPanelSyncBusy = true;
    const panelToRefresh = activeStudentPanel;
    try {
      const authState = await supabaseClient.auth.getSession();
      if (!authState.data?.session?.user || currentPortal !== PORTALS.student || activeStudentPanel !== panelToRefresh) return;
      await selectPanel(panelToRefresh);
      lastStudentPanelSync = Date.now();
    } catch (error) {
      console.warn("RSEEN student live sync will retry:", error);
    } finally {
      studentPanelSyncBusy = false;
    }
  }

  // Admin changes are saved to the shared Supabase database. Student screens
  // automatically re-read their current panel on a short interval, across devices.
  // Returning to the app or browser tab triggers an immediate refresh.
  setInterval(() => { syncOpenStudentPanel(false); }, 15000);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") syncOpenStudentPanel(true);
  });
  window.addEventListener("focus", () => syncOpenStudentPanel(true));

  async function callEdgeFunction(fnName, action, payload = {}) {
    const { data: { session } } = await supabaseClient.auth.getSession();
    const res = await fetch(`${SUPABASE_URL}/functions/v1/${fnName}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${session?.access_token || SUPABASE_KEY}`
      },
      body: JSON.stringify({ action, ...payload })
    });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  }


  // Device notifications for new RSEEN announcements and chat messages.
  let rseenNotificationChannels = [];
  function rseenNotificationsEnabled() {
    return ("Notification" in window) && Notification.permission === "granted" &&
      localStorage.getItem("rseen-device-notifications") !== "off";
  }
  function updateRseenNotificationButton() {
    const button = document.getElementById("enable-notifications-btn");
    if (!button) return;
    if (!("Notification" in window)) { button.textContent = "Notifications unavailable"; button.disabled = true; }
    else if (Notification.permission === "denied") { button.textContent = "Notifications blocked"; }
    else if (rseenNotificationsEnabled()) { button.textContent = "🔔 Notifications on"; }
    else { button.textContent = "🔕 Enable notifications"; }
  }
  async function showRseenDeviceNotification(title, body, tag) {
    if (!rseenNotificationsEnabled()) return;
    const options = { body: String(body || "You have a new RSEEN update.").slice(0, 180), icon: "/assets/file_000000009e009210a5c4a2741a91a7b1.png", badge: "/assets/file_000000009e009210a5c4a2741a91a7b1.png", tag: String(tag || "rseen-update"), renotify: false, data: { url: "/?portal=student" } };
    try {
      if ("serviceWorker" in navigator) { const registration = await navigator.serviceWorker.ready; await registration.showNotification(String(title || "RSEEN update"), options); }
      else new Notification(String(title || "RSEEN update"), options);
    } catch (error) { console.warn("RSEEN device notification could not be shown:", error); }
  }
  async function stopRseenNotificationChannels() {
    const channels = rseenNotificationChannels.splice(0);
    await Promise.all(channels.map(channel => supabaseClient.removeChannel(channel).catch(() => {})));
  }
  async function startRseenNotificationChannels(user) {
    await stopRseenNotificationChannels();
    if (!user?.id) return;
    const notificationsChannel = supabaseClient.channel("rseen-device-notifications-" + user.id)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications" }, payload => {
        const item = payload.new || {};
        if (item.recipient_id && item.recipient_id !== user.id) return;
        showRseenDeviceNotification(item.title || "RSEEN announcement", item.message || "A new announcement is available in your RSEEN dashboard.", "rseen-notice-" + item.id);
      }).subscribe();
    const chatChannel = supabaseClient.channel("rseen-device-chat-" + user.id)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "rseen_chat_messages" }, payload => {
        const item = payload.new || {};
        if (item.sender_id === user.id) return;
        showRseenDeviceNotification("New RSEEN message", item.message_text || (item.attachment_name ? "A new attachment was shared." : "You have a new chat message."), "rseen-chat-" + item.id);
      }).subscribe();
    rseenNotificationChannels.push(notificationsChannel, chatChannel);
  }
  async function requestRseenDeviceNotifications() {
    if (!("Notification" in window)) { alert("This browser does not support device notifications. Please use an updated Chrome, Edge or supported browser."); return; }
    if (Notification.permission === "denied") { alert("Notifications are blocked for RSEEN. Open your browser or device site settings, allow notifications for rseen-portal.pages.dev, then return here."); updateRseenNotificationButton(); return; }
    if (Notification.permission !== "granted" && await Notification.requestPermission() !== "granted") { updateRseenNotificationButton(); return; }
    localStorage.setItem("rseen-device-notifications", "on");
    updateRseenNotificationButton();
    const state = await supabaseClient.auth.getSession();
    if (state.data?.session?.user) await startRseenNotificationChannels(state.data.session.user);
    await showRseenDeviceNotification("RSEEN notifications enabled", "New RSEEN announcements and chat alerts will appear while the website or installed app is running.", "rseen-notifications-enabled");
  }
  function initRseenDeviceNotifications() {
    const button = document.getElementById("enable-notifications-btn");
    if (button) button.addEventListener("click", async () => {
      if (rseenNotificationsEnabled()) { localStorage.setItem("rseen-device-notifications", "off"); await stopRseenNotificationChannels(); updateRseenNotificationButton(); }
      else await requestRseenDeviceNotifications();
    });
    updateRseenNotificationButton();
    supabaseClient.auth.getSession().then(({ data }) => { if (data?.session?.user && rseenNotificationsEnabled()) startRseenNotificationChannels(data.session.user); }).catch(() => {});
    supabaseClient.auth.onAuthStateChange((event, session) => {
      if (session?.user && rseenNotificationsEnabled()) window.setTimeout(() => startRseenNotificationChannels(session.user), 0);
      else if (event === "SIGNED_OUT") stopRseenNotificationChannels();
    });
  }

  function showScreen(screen) {
    [homeScreen, dashboardShell].forEach(s => {
      if (s) s.hidden = (s !== screen);
    });
  }


  async function openPortal(portalKey) {
    currentPortal = PORTALS[portalKey];
    if (!currentPortal) return;
    if (sidebarPortal) sidebarPortal.textContent = currentPortal.label;
    buildNav();
    showScreen(dashboardShell);
    const { data: { session }, error } = await supabaseClient.auth.getSession();
    if (error) return renderMessage("Unable to check your secure sign-in. Please refresh and try again.");

    if (session?.user) {
      let initialPanel=currentPortal.panels[0];
      try {
        // Apply student restrictions only after authentication; login and registration
        // must remain available even during maintenance or when the portal is paused.
        if (portalKey === "student") await applyStudentEngineControls();
        if (portalKey === "admin") {
          const access = await supabaseClient.rpc("get_rseen_admin_overview");
          if (access.error) {
            const accessMessage = String(access.error.message || "");
            if (/administrator access required|not authorised|not authorized|permission denied/i.test(accessMessage)) {
              throw new Error("This account is not an authorised RSEEN administrator. Please use the approved administrator account.");
            }
            throw new Error("RSEEN could not verify administrator access because the backend check failed. Please retry; your sign-in session is preserved.");
          }
        } else {
          const profile = await supabaseClient
            .from("student_profiles")
            .select("user_id")
            .eq("user_id", session.user.id)
            .maybeSingle();
          if (profile.error) throw profile.error;
          if (!profile.data) {
            const leaderAccount=await supabaseClient.from("leadership_identity_cards").select("id,leadership_profile_id").eq("account_user_id",session.user.id).eq("identity_status","active").in("account_status",["active","invited"]).limit(1).maybeSingle();
            if(leaderAccount.error)throw leaderAccount.error;
            if(!leaderAccount.data)throw new Error("This account does not have an active RSEEN student or leadership profile.");
            initialPanel=currentPortal.panels.find(item=>item.id==="leadership-workspace")||currentPortal.panels[0];
          }
          const accountState=await supabaseClient.from("profiles").select("account_status").eq("id",session.user.id).maybeSingle();
          if(accountState.error)throw accountState.error;
          if(accountState.data?.account_status==="suspended")throw new Error("This student account is suspended. Please contact RSEEN support.");
        }
        const notice = document.querySelector(".sidebar-notice");
        if (notice) notice.textContent = "Secure account access";
        await selectPanel(initialPanel);
        return;
      } catch (accessError) {
        const message = String(accessError?.message || "");
        const isDefinitiveAccessDenial = /not authorised|not authorized|administrator access required|permission denied|does not have a RSEEN student profile|account is suspended/i.test(message);
        // Preserve valid sessions when a temporary database or network check fails.
        if (isDefinitiveAccessDenial) await supabaseClient.auth.signOut();
        renderAuthPanel(portalKey);
        const status = panelContent.querySelector('[role="status"]');
        if (status) {
          status.textContent = message || "This account could not be verified for this portal. Please try again.";
          status.style.color = "#b42318";
        }
        return;
      }
    }
    renderAuthPanel(portalKey);
  }

  function renderAuthPanel(portalKey) {
    const isAdmin = portalKey === "admin";
    panelContent.innerHTML = "";
    const wrap = document.createElement("section");
    wrap.className = "auth-form";

    const heading = document.createElement("h3");
    heading.textContent = isAdmin ? "Administrator Sign In" : "Student Account Access";
    const intro = document.createElement("p");
    intro.textContent = isAdmin
      ? "Sign in with the approved administrator email address and password. Access is checked securely against the RSEEN administrator records."
      : "Sign in with the email address and personal login code you created during registration. New students can register here.";

    const form = document.createElement("form");
    form.className = "auth-form";
    const levelOptions = ["JSS 1","JSS 2","JSS 3"];

    form.innerHTML = `
      <div class="form-field"><label for="rseen-email">Email address</label><input id="rseen-email" name="email" type="email" autocomplete="username" required></div>
      <div class="form-field"><label for="rseen-password">${isAdmin ? "Administrator password" : "Student login code"}</label><input id="rseen-password" name="password" type="password" autocomplete="current-password" required placeholder="${isAdmin ? "Enter administrator password" : "Enter the code you created during registration"}"></div>
      ${!isAdmin ? '<div id="rseen-register-fields" hidden><div class="form-field"><label for="rseen-fullname">Full name</label><input id="rseen-fullname" name="full_name" maxlength="120" autocomplete="name" placeholder="Enter your full name"></div><div class="form-field"><label for="rseen-nationality">Nationality</label><select id="rseen-nationality" name="nationality"><option value="">Select your African nationality</option>'+window.RSEEN_AFRICAN_NATIONALITY_OPTIONS+'</select></div><div class="form-field"><label for="rseen-country-study">Country where you study</label><select id="rseen-country-study" name="country_of_study"><option value="">Select your country of study</option>'+window.RSEEN_AFRICAN_NATIONALITY_OPTIONS+'</select></div><div class="form-field"><label for="rseen-level">Academic level</label><select id="rseen-level" name="class_level"><option value="">Select your class</option>'+levelOptions.map(x=>'<option value="'+x+'">'+x+'</option>').join("")+'</select></div><div class="form-field" id="rseen-dept-wrap" hidden><label for="rseen-dept">SSS department</label><select id="rseen-dept" name="department"><option value="">Select department</option><option>Science</option><option>Arts</option><option>Commercial</option></select></div></div>' : ""}
      <button class="btn btn-primary" type="submit">Sign In</button>
      ${!isAdmin ? '<button class="btn btn-secondary" id="rseen-register" type="button">New student? Create an account</button>' : ""}
      <button class="btn btn-secondary" id="rseen-reset" type="button">Forgot ${isAdmin ? "password" : "login code"}?</button>`;
    const status = document.createElement("p");
    status.setAttribute("role","status");
    status.setAttribute("aria-live","polite");

    const level = form.querySelector("#rseen-level");
    const deptWrap = form.querySelector("#rseen-dept-wrap");
    if (level) level.addEventListener("change", () => { deptWrap.hidden = !level.value.startsWith("SSS"); });
    const email = form.querySelector("#rseen-email");
    const password = form.querySelector("#rseen-password");
    // Make student credentials easier to enter correctly on mobile keyboards.
    email.setAttribute("autocapitalize", "none");
    email.setAttribute("spellcheck", "false");
    email.setAttribute("inputmode", "email");
    password.setAttribute("autocapitalize", "none");
    password.setAttribute("spellcheck", "false");
    const visibilityToggle = document.createElement("button");
    visibilityToggle.type = "button";
    visibilityToggle.className = "btn btn-secondary";
    visibilityToggle.textContent = isAdmin ? "Show password" : "Show login code";
    visibilityToggle.setAttribute("aria-controls", "rseen-password");
    visibilityToggle.setAttribute("aria-pressed", "false");
    visibilityToggle.addEventListener("click", () => {
      const reveal = password.type === "password";
      password.type = reveal ? "text" : "password";
      visibilityToggle.textContent = reveal ? (isAdmin ? "Hide password" : "Hide login code") : (isAdmin ? "Show password" : "Show login code");
      visibilityToggle.setAttribute("aria-pressed", String(reveal));
    });
    password.insertAdjacentElement("afterend", visibilityToggle);
    const setBusy = busy => form.querySelectorAll("button").forEach(button => button.disabled = busy);

    form.onsubmit = async event => {
      event.preventDefault();
      setBusy(true);
      status.textContent = "Signing in…";
      try {
        const { data, error } = await supabaseClient.auth.signInWithPassword({
          email: email.value.trim().toLowerCase(),
          password: password.value
        });
        if (error) throw error;

        if (isAdmin) {
          const check = await supabaseClient.rpc("get_rseen_admin_overview");
          if (check.error) {
            const accessMessage = String(check.error.message || "");
            if (/administrator access required|not authorised|not authorized|permission denied/i.test(accessMessage)) {
              await supabaseClient.auth.signOut();
              throw new Error("This account is not an authorised RSEEN administrator. Please use the approved administrator account.");
            }
            throw new Error("Your sign-in was accepted, but RSEEN could not complete the administrator access check. Please check your connection and try again. Your account has not been removed.");
          }
        } else {
          const profile = await supabaseClient.from("student_profiles")
            .select("user_id")
            .eq("user_id", data.user.id)
            .maybeSingle();
          if (profile.error) throw profile.error;
          if (!profile.data) {
            await supabaseClient.auth.signOut();
            throw new Error("This account does not have a RSEEN student profile. Please register as a student.");
          }
          const account = await supabaseClient.from("profiles")
            .select("account_status")
            .eq("id", data.user.id)
            .maybeSingle();
          if (account.error) throw account.error;
          if (account.data?.account_status === "suspended") {
            await supabaseClient.auth.signOut();
            throw new Error("This student account is suspended. Please contact RSEEN support.");
          }
        }
        await recordSecurityEvent("login_success");
        await openPortal(portalKey);
      } catch (error) {
        const rawMessage = String(error?.message || "");
        if (/invalid login credentials/i.test(rawMessage)) {
          status.textContent = "The email address or login code is incorrect. Check both carefully. If you have forgotten your code, use “Forgot login code?” and follow the secure email link.";
        } else if (/email not confirmed/i.test(rawMessage)) {
          status.textContent = "Please confirm your email address first. Check your inbox and spam folder for the RSEEN confirmation email.";
        } else if (/too many requests|rate limit/i.test(rawMessage)) {
          status.textContent = "Too many sign-in attempts. Please wait a few minutes before trying again.";
        } else if (/fetch|network|failed to connect/i.test(rawMessage)) {
          status.textContent = "RSEEN could not reach the sign-in service. Check your internet connection and try again.";
        } else {
          status.textContent = rawMessage || "Sign-in failed. Please try again.";
        }
        status.style.color = "#b42318";
        setBusy(false);
      }
    };

    const register = form.querySelector("#rseen-register");
    const registerFields = form.querySelector("#rseen-register-fields");
    if(register) getPlatformSetting("registration_enabled",true).then(enabled=>{if(enabled===false){register.disabled=true;register.textContent="Registration temporarily paused";}});
    let registrationMode = false;
    if (register) register.onclick = async () => {
      if (!registrationMode) {
        registrationMode = true;
        registerFields.hidden = false;
        register.textContent = "Complete Student Registration";
        form.querySelector('button[type="submit"]').hidden = true;
        password.autocomplete = "new-password";
        password.minLength = 8;
        password.placeholder = "Create a login code (at least 8 characters)";
        form.querySelector("#rseen-fullname").required = true;
        level.required = true;
        status.textContent = "Enter your full name, email address, login code and class to register.";
        return;
      }
      const fullName = form.querySelector("#rseen-fullname").value.trim();
      const classLevel = level.value;
      const department = form.querySelector("#rseen-dept")?.value || "";
      const nationality = form.querySelector("#rseen-nationality")?.value || "";
      const countryOfStudy = form.querySelector("#rseen-country-study")?.value || "";
      if (!fullName || !email.value.trim() || password.value.length < 8 || !nationality || !countryOfStudy || !classLevel || (classLevel.startsWith("SSS") && !department)) {
        status.textContent = "Enter your full name, email address, login code (at least 8 characters), African nationality, country of study, class and SSS department where applicable.";
        status.style.color = "#b42318";
        return;
      }
      setBusy(true);
      status.textContent = "Creating your student account…";
      try {
        const { data, error } = await supabaseClient.auth.signUp({
          email: email.value.trim(),
          password: password.value,
          options: {
            emailRedirectTo: window.location.origin,
            data: {
              account_type: "student",
              full_name: fullName,
              class_level: classLevel,
              department: classLevel.startsWith("SSS") ? department : null,
              nationality,
              country_of_study: countryOfStudy
            }
          }
        });
        if (error) throw error;
        status.style.color = "green";
        status.textContent = data.session
          ? "Student account created. You can now sign in with your email address and login code."
          : "Registration received. Confirm your email address using the message sent to you, then sign in with your email address and login code.";
      } catch (error) {
        status.textContent = error.message || "Registration failed.";
        status.style.color = "#b42318";
      } finally {
        setBusy(false);
      }
    };

    form.querySelector("#rseen-reset").onclick = async () => {
      if (!email.value.trim()) {
        status.textContent = "Enter your email address first.";
        return;
      }
      setBusy(true);
      try {
        const { error } = await supabaseClient.auth.resetPasswordForEmail(email.value.trim(), {
          redirectTo: window.location.origin + "/?rseen-recovery=1&portal=" + portalKey
        });
        if (error) throw error;
        status.textContent = "If the account exists, a secure password-reset email has been sent.";
        status.style.color = "green";
      } catch (error) {
        status.textContent = error.message || "Password reset could not be requested.";
        status.style.color = "#b42318";
      } finally {
        setBusy(false);
      }
    };

    wrap.append(heading, intro, form, status);
    panelContent.append(wrap);
  }

  supabaseClient.auth.onAuthStateChange((event, session) => {
    if (event !== "PASSWORD_RECOVERY" || !session?.user) return;
    showScreen(dashboardShell);
    panelContent.innerHTML = "";
    const section = document.createElement("section");
    section.className = "auth-form";
    const heading = document.createElement("h3");
    heading.textContent = "Set a New RSEEN Password";
    const note = document.createElement("p");
    note.textContent = "Choose a new password of at least 8 characters. Save it here before returning to sign in.";
    const form = document.createElement("form");
    form.className = "auth-form";
    form.innerHTML = '<div class="form-field"><label for="rseen-new-password">New password</label><input id="rseen-new-password" type="password" minlength="8" autocomplete="new-password" required></div><div class="form-field"><label for="rseen-confirm-password">Confirm new password</label><input id="rseen-confirm-password" type="password" minlength="8" autocomplete="new-password" required></div><button class="btn btn-primary" type="submit">Save New Password</button>';
    const status = document.createElement("p");
    status.setAttribute("role","status");
    status.setAttribute("aria-live","polite");
    form.onsubmit = async (e) => {
      e.preventDefault();
      const first = form.querySelector("#rseen-new-password").value;
      const second = form.querySelector("#rseen-confirm-password").value;
      if (first.length < 8 || first !== second) {
        status.textContent = first !== second ? "The passwords do not match." : "Use at least 8 characters.";
        status.style.color = "#b42318";
        return;
      }
      const button = form.querySelector('button[type="submit"]');
      button.disabled = true;
      status.textContent = "Saving your new password…";
      const { error } = await supabaseClient.auth.updateUser({ password: first });
      if (error) {
        status.textContent = error.message || "Password could not be updated. Request a fresh reset email.";
        status.style.color = "#b42318";
        button.disabled = false;
        return;
      }
      await supabaseClient.auth.signOut();
      status.textContent = "Password saved successfully. Return to the login page and sign in with your new password.";
      status.style.color = "green";
      form.reset();
      const back = document.createElement("button");
      back.type = "button";
      back.className = "btn btn-secondary";
      back.textContent = "Return to RSEEN Login";
      back.onclick = () => { window.history.replaceState({}, "", window.location.pathname); showScreen(homeScreen); renderAuthPanel(new URLSearchParams(window.location.search).get("portal") === "student" ? "student" : "admin"); };
      section.appendChild(back);
    };
    section.append(heading, note, form, status);
    panelContent.appendChild(section);
  });

  function renderMessage(message) {
    panelContent.innerHTML = "";
    const p=document.createElement("p"); p.textContent=message; panelContent.appendChild(p);
  }

  // Student login and registration, plus administrator email-and-password sign-in, are enabled.

  const PANEL_DATA = {
    overview:["monthly_sessions","session_id"], profile:["profiles","id"], "subject-selection":["subject_offerings","session_id"],
    "my-subjects":["subject_selections","student_id"], assignments:["academic_activities","activity_type"],
    tests:["academic_activities","activity_type"], examinations:["academic_activities","activity_type"],
    "learning-centre":["learning_resources","resource_type"], "external-exam-preparation":["learning_resources","exam_name"],
    results:["student_results","student_id"], rewards:["rewards","student_id"], scholarships:["scholarships","is_active"],
    certificates:["certificates","student_id"], announcements:["notifications","recipient_id"], subscription:["payments","student_id"],
    help:["support_tickets","student_id"], settings:["profiles","id"],
    students:["student_profiles","user_id"], levels:["academic_levels","id"], subjects:["subjects","id"],
    assessments:["academic_activities","id"], "question-bank":["question_bank_items","id"], courses:["learning_resources","id"],
    rankings:["student_results","id"], sessions:["monthly_sessions","id"], complaints:["support_tickets","id"],
    schools:["schools","id"], staff:["admin_memberships","user_id"], logs:["audit_logs","id"],
    security:["security_events","id"], reports:["student_results","id"], content:["website_content","id"]
  };

  async function renderSubjectSelectionPanel() {
    const { data: { session } } = await supabaseClient.auth.getSession();
    const user = session && session.user;
    if (!user) return renderMessage("Subject selection is available after student registration and payment confirmation. You can explore this dashboard in public preview mode.");
    panelContent.textContent = "Loading available subjects…";
    try {
      const [studentRes, sessionRes] = await Promise.all([
        supabaseClient.from("student_profiles").select("class_level,department,country_of_study,nationality").eq("user_id",user.id).maybeSingle(),
        supabaseClient.from("monthly_sessions").select("id,title,monthly_fee_ngn,starts_on,ends_on").eq("status","active").order("starts_on",{ascending:false}).limit(1).maybeSingle()
      ]);
      if (studentRes.error) throw studentRes.error;
      if (sessionRes.error) throw sessionRes.error;
      if (!studentRes.data) throw new Error("Complete your student profile first.");
      const studyCountry=studentRes.data.country_of_study||studentRes.data.nationality||"Nigeria";
      if (studyCountry !== "Nigeria") {
        panelContent.innerHTML="";
        const notice=document.createElement("section");notice.className="admin-record-card";
        const title=document.createElement("h3");title.textContent="RSEEN is preparing your country curriculum";
        const copy=document.createElement("p");copy.textContent="Your African country is registered with RSEEN. Monthly subject selection, assessment schedules and local payment options for "+studyCountry+" are being configured and verified. We will not show you Nigerian subjects or ask you to pay in Nigerian naira while your country setup is pending.";
        notice.append(title,copy);panelContent.append(notice);return;
      }
      if (!sessionRes.data) throw new Error("There is no active monthly session.");
      const student = studentRes.data, active = sessionRes.data;
      const [offers, saved, paid] = await Promise.all([
        supabaseClient.from("subject_offerings").select("id,department,subjects(name,code)").eq("session_id",active.id).eq("class_level",student.class_level).eq("is_active",true),
        supabaseClient.from("subject_selections").select("subject_offering_id").eq("student_id",user.id).eq("session_id",active.id),
        supabaseClient.from("payments").select("id").eq("student_id",user.id).eq("session_id",active.id).eq("status","confirmed").limit(1)
      ]);
      if (offers.error) throw offers.error;
      if (saved.error) throw saved.error;
      if (paid.error) throw paid.error;
      const available = (offers.data || []).filter(x => student.class_level.startsWith("SSS") ? x.department === student.department : !x.department).sort((a,b)=>(a.subjects?.name||"").localeCompare(b.subjects?.name||""));
      const selected = new Set((saved.data || []).map(x => x.subject_offering_id));
      panelContent.innerHTML = "";
      const h = document.createElement("h3"); h.textContent = active.title + " — " + student.class_level;
      const p = document.createElement("p"); p.textContent = "Monthly fee: ₦" + Number(active.monthly_fee_ngn).toLocaleString("en-NG") + ". Choose exactly 8 subjects for your class" + (student.class_level.startsWith("SSS") ? " and " + (student.department || "your department") : "") + ". Once saved, your 32 monthly activities will be prepared."; 
      const form = document.createElement("form"); form.className = "auth-form";
      const count = document.createElement("p");
      count.className = "subject-selection-count";
      const status = document.createElement("p"); status.setAttribute("role","status");
      const list = document.createElement("div"); list.style.display = "grid"; list.style.gap = "10px";
      available.forEach(item => {
        const label = document.createElement("label"); label.style.display = "flex"; label.style.gap = "10px";
        const input = document.createElement("input"); input.type = "checkbox"; input.name = "subject"; input.value = item.id; input.checked = selected.has(item.id);
        const name = item.subjects && item.subjects.name ? item.subjects.name : "Subject";
        const code = item.subjects && item.subjects.code ? " (" + item.subjects.code + ")" : "";
        label.append(input,document.createTextNode(name + code)); list.appendChild(label);
      });
      const button = document.createElement("button"); button.type = "submit"; button.className = "btn btn-primary"; button.textContent = "Save exactly 8 subjects";
      const selectionLocked=selected.size===8;
      const refreshCount = () => { const n = form.querySelectorAll("input[name=subject]:checked").length; count.textContent = n + " of 8 subjects selected" + (n===8 ? " · Ready to save" : " · " + (8-n) + " more needed"); form.querySelectorAll("input[name=subject]").forEach(x => { x.disabled = selectionLocked || (n >= 8 && !x.checked); }); button.disabled = selectionLocked || n!==8 || !paid.data?.length || available.length<8; };
      if(selectionLocked){button.disabled=true;status.textContent="Your eight subjects are saved and locked for this monthly session. They remain unchanged until the session end date.";}
      list.addEventListener("change",refreshCount);
      form.append(count,list,button,status); panelContent.append(h,p,form); refreshCount();
      if (!paid.data || !paid.data.length) { status.textContent = "Your monthly payment must be confirmed by an administrator before saving subjects."; button.disabled = true; }
      if (selectionLocked) {
        const shortcuts=document.createElement("section");shortcuts.className="admin-record-card";
        const shortcutsTitle=document.createElement("h3");shortcutsTitle.textContent="Your monthly activities";
        const shortcutsText=document.createElement("p");shortcutsText.textContent="Your eight subjects are already saved. Open your 8 tests, 8 examinations and 8 course activities below.";
        shortcuts.append(shortcutsTitle,shortcutsText);
        [["Tests","tests"],["Examinations","examinations"]].forEach(([label,panelId])=>{const action=document.createElement("button");action.type="button";action.textContent="Open "+label;action.addEventListener("click",()=>panelId==="learning-centre"?renderStudentLearningCentrePanel():renderStudentAiContentPanel(panelId));shortcuts.append(action);});
        panelContent.append(shortcuts);
      }
      if (student.class_level.startsWith("SSS") && !student.department) { status.textContent = "Your profile is missing your SSS department. Update your profile to Science, Arts or Commercial before selecting subjects."; button.disabled = true; }
      else if (available.length < 8) { status.textContent = "Only " + available.length + " approved subjects are configured for your class and department. RSEEN Administration must add at least eight before you can continue."; button.disabled = true; }
      form.onsubmit = async event => {
        event.preventDefault();
        if(selectionLocked){status.textContent="Your subject selection is locked until this monthly session ends.";return;}
        const ids = Array.from(form.querySelectorAll("input[name=subject]:checked")).map(x => x.value);
        if (ids.length !== 8) { status.textContent = "Select exactly 8 subjects."; return; }
        if (!paid.data || !paid.data.length) { status.textContent = "Payment confirmation is required."; return; }
        button.disabled = true; status.textContent = "Saving…";
        try {
          const savedResult = await supabaseClient.rpc("save_rseen_subject_selections", {
            p_session_id: active.id,
            p_subject_offering_ids: ids
          });
          if (savedResult.error) throw savedResult.error;
          if (!savedResult.data?.success || savedResult.data?.selected_count !== 8) {
            throw new Error(savedResult.data?.error || "The server did not confirm all eight subject selections.");
          }
          panelContent.innerHTML = "";
          const successCard = document.createElement("section"); successCard.className = "admin-record-card";
          const successTitle = document.createElement("h3"); successTitle.textContent = "Your 8 subjects are saved successfully";
          const successText = document.createElement("p"); successText.textContent = "Your eight subjects are saved. RSEEN is preparing tests, examinations and one course activity for each of your eight subjects.";
          successCard.append(successTitle,successText);
          const activityActions = document.createElement("div"); activityActions.className = "overview-plan-actions";
          [["Tests","tests"],["Examinations","examinations"],["Courses & Lessons","learning-centre"]].forEach(([label,panelId])=>{
            const action=document.createElement("button");action.type="button";action.textContent="Open "+label;
            action.addEventListener("click",()=>panelId==="learning-centre"?renderStudentLearningCentrePanel():renderStudentAiContentPanel(panelId));
            activityActions.append(action);
          });
          const note=document.createElement("p");note.textContent="You can now begin your monthly work. Assignments cover five randomly selected subjects and are graded by the RSEEN marking team. Tests and examinations cover all eight selected subjects; your eight course activities are prepared automatically.";
          successCard.append(activityActions,note);panelContent.append(successCard);
        } catch (err) { status.textContent = err.message || "Unable to save subjects."; button.disabled = false; }
      };
    } catch (err) { renderMessage(err.message || "Unable to load subject selection."); }
  }
  async function renderMySubjectsPanel() {
    const auth = await supabaseClient.auth.getSession();
    const user = auth.data.session?.user;
    if (!user) return renderAuthPanel("student");
    panelContent.textContent = "Loading your selected subjects…";
    try {
      const today=new Date().toISOString().slice(0,10);
      const sessionResult = await supabaseClient.from("monthly_sessions")
        .select("id,title,starts_on,ends_on").eq("status","active")
        .order("starts_on",{ascending:false}).limit(1).maybeSingle();
      if (sessionResult.error) throw sessionResult.error;
      if (!sessionResult.data) {
        panelContent.innerHTML = "";
        const empty = document.createElement("section"); empty.className = "admin-record-card";
        const title = document.createElement("h3"); title.textContent = "No active monthly session";
        const copy = document.createElement("p"); copy.textContent = "Your selected subjects will appear here when RSEEN opens the next monthly session.";
        empty.append(title,copy); panelContent.append(empty); return;
      }
      const active = sessionResult.data;
      const result = await supabaseClient.from("subject_selections")
        .select("id,selected_at,subject_offerings!inner(class_level,department,subjects(name,code))")
        .eq("student_id",user.id).eq("session_id",active.id).order("selected_at",{ascending:true});
      if (result.error) throw result.error;
      const records = result.data || [];
      panelContent.innerHTML = "";
      const header = document.createElement("section"); header.className = "admin-record-card";
      const heading = document.createElement("h3"); heading.textContent = active.title;
      const count = document.createElement("p"); count.textContent = records.length + " of 8 selected subjects";
      const dates = document.createElement("p"); dates.textContent = "Monthly period: " + active.starts_on + " to " + active.ends_on;
      header.append(heading,count,dates); panelContent.append(header);
      const progress = document.createElement("div"); progress.style.background = "#e8edf3";
      progress.style.borderRadius = "999px"; progress.style.overflow = "hidden";
      const fill = document.createElement("span"); fill.style.display = "block"; fill.style.height = "8px";
      fill.style.width = Math.min(100,records.length / 8 * 100) + "%";
      fill.style.background = "#b88a35"; progress.append(fill); panelContent.append(progress);
      if (!records.length) {
        const empty = document.createElement("p");
        empty.textContent = "You have not selected subjects for this session yet. Open Subject Selection to choose exactly eight subjects after your payment is confirmed.";
        panelContent.append(empty);
      } else {
        const list = document.createElement("div"); list.className = "admin-record-card";
        records.forEach(record => {
          const offering = record.subject_offerings || {}; const subject = offering.subjects || {};
          const line = document.createElement("p");
          line.style.margin = "7px 0";
          line.textContent = subject.name || "Subject";
          list.append(line);
        });
        panelContent.append(list);
      }
      const action = document.createElement("button"); action.type = "button"; action.className = "btn btn-secondary";
      action.textContent = "Refresh selected subjects"; action.onclick = () => renderMySubjectsPanel();
      panelContent.append(action);
    } catch (error) {
      console.error("RSEEN My Subjects load failed:",error);
      renderMessage("Your selected subjects could not be loaded. " + (error.message || "Please refresh and try again."));
    }
  }

  async function renderDataPanel(panel) {
    const sessionResult=await supabaseClient.auth.getSession();
    const user=sessionResult.data.session?.user;
    if(!user) return renderAuthPanel(currentPortal===PORTALS.admin ? "admin" : "student");
    const config=PANEL_DATA[panel.id];
    if(!config) return renderMessage("This panel is being prepared for its database connection.");
    const table=config[0];
    const admin=currentPortal===PORTALS.admin;
    panelContent.innerHTML='<p>Loading live RSEEN records…</p>';
    let query=supabaseClient.from(table).select("*").limit(100);
    const studentScoped=["activity_submissions","student_results","rewards","certificates","payments","support_tickets","subject_selections","student_profiles","student_bank_details","scholarship_applications"];
    if(!admin && studentScoped.includes(table)) {
      const key=table==="student_profiles"?"user_id":table==="profiles"?"id":"student_id";
      query=query.eq(key,user.id);
    }
    if(!admin && table==="profiles") query=query.eq("id",user.id);
    if(!admin && table==="notifications") query=query.or("recipient_id.is.null,recipient_id.eq."+user.id);
    if(table==="academic_activities") {
      const activityType = panel.id==="assignments" ? "assignment" :
        panel.id==="tests" ? "test" :
        panel.id==="examinations" ? "examination" : null;
      if(activityType) query=query.eq("activity_type",activityType);
      if(!admin) query=query.eq("is_published",true);
    }
    if(table==="learning_resources" && !admin) query=query.eq("is_published",true);
    if(!admin && table==="question_bank_items") return renderMessage("Question-bank answer keys are protected. Use the published assessment panels to attempt questions.");
    const {data,error}=await query;
    if(error) return renderMessage("Could not load this panel: "+error.message);
    const records=data||[];
    panelContent.innerHTML="";
    const intro=document.createElement("p");
    intro.textContent=records.length+" record(s) loaded from "+table+".";
    panelContent.appendChild(intro);
    // Admin write actions are intentionally implemented per panel with validated fields.
    // Do not expose a generic JSON insert editor across unrelated database tables.
    if(!records.length) { const empty=document.createElement("p");empty.textContent="No records are available yet.";panelContent.appendChild(empty);return; }
    const tableEl=document.createElement("div");tableEl.style.overflowX="auto";
    const htmlTable=document.createElement("table");htmlTable.style.width="100%";htmlTable.style.borderCollapse="collapse";
    const keys=Object.keys(records[0]).filter(k=>!["answer_key","verification_code","account_number"].includes(k)).slice(0,7);
    const head=document.createElement("tr");keys.forEach(k=>{const th=document.createElement("th");th.textContent=k.replaceAll("_"," ");th.style.textAlign="left";th.style.padding="8px";head.appendChild(th);});htmlTable.appendChild(head);
    records.forEach(row=>{const tr=document.createElement("tr");keys.forEach(k=>{const td=document.createElement("td");const v=row[k];td.textContent=v===null?"—":typeof v==="object"?JSON.stringify(v):String(v);td.style.padding="8px";td.style.borderTop="1px solid #ddd";tr.appendChild(td);});htmlTable.appendChild(tr);});
    tableEl.appendChild(htmlTable);panelContent.appendChild(tableEl);
  }
  const ADMIN_MANAGER_CONFIG = {
    levels: [{title:"Academic Levels",table:"academic_levels",fields:[["code","Level code","text",true],["name","Level name","text",true],["stage","Stage","select",true,["junior_secondary","senior_secondary"]],["sort_order","Display order","number",true],["is_active","Active","boolean",false]]},
      {title:"Subjects",table:"subjects",fields:[["name","Subject name","text",true],["code","Subject code","text",true],["department","Department (optional)","select",false,["","Science","Arts","Commercial","General"]],["is_active","Active","boolean",false]]},
      {title:"Subject Offerings",table:"subject_offerings",fields:[["session_id","Monthly session ID","text",true],["subject_id","Subject ID","text",true],["class_level","Class level","select",true,["JSS 1","JSS 2","JSS 3","SSS 1","SSS 2","SSS 3"]],["department","Department (JSS leave blank)","select",false,["","Science","Arts","Commercial","General"]],["is_active","Active","boolean",false]]}],
    assignments:[{title:"Assignments, Tests & Examinations",table:"academic_activities",fields:[["session_id","Monthly session ID","text",true],["subject_offering_id","Subject offering ID","text",true],["activity_type","Activity type","select",true,["assignment","test","examination","course"]],["title","Title","text",true],["instructions","Instructions","textarea",false],["duration_minutes","Duration (minutes)","number",false],["available_from","Available from","datetime-local",false],["due_at","Deadline","datetime-local",false],["max_score","Maximum score","number",true],["is_published","Published to students","boolean",false]]}],
    "question-bank":[{title:"Question Bank",table:"question_bank_items",fields:[["session_id","Monthly session ID","text",true],["subject_offering_id","Subject offering ID","text",true],["activity_type","Assessment type","select",true,["assignment","test","examination"]],["question_text","Question","textarea",true],["question_type","Question type","select",true,["multiple_choice","short_answer","essay"]],["options","Options (JSON)","textarea",false],["answer_key","Answer key (JSON)","textarea",true],["explanation","Explanation","textarea",false],["difficulty","Difficulty","select",true,["easy","medium","hard"]],["marks","Marks","number",true],["is_approved","Approved","boolean",false],["is_active","Active","boolean",false]]}],
    courses:[{title:"Courses & Learning Resources",table:"learning_resources",fields:[["resource_type","Resource type","select",true,["course","lesson","video","document","link"]],["exam_name","Exam (optional)","text",false],["class_level","Class level","select",false,["JSS 1","JSS 2","JSS 3","SSS 1","SSS 2","SSS 3"]],["department","Department (optional)","select",false,["","Science","Arts","Commercial","General"]],["subject_id","Subject ID (optional)","text",false],["title","Title","text",true],["description","Description","textarea",false],["content","Learning content","textarea",false],["resource_url","Resource URL","url",false],["exam_year","Past-question year","number",false],["exam_subject","Exam subject","text",false],["source_name","Source / publisher","text",false],["source_verified","Source verified by RSEEN","boolean",false],["access_note","Access / copyright note","textarea",false],["is_published","Published","boolean",false]]}],
    "external-exam-preparation":[{title:"External Examination Preparation Publisher",table:"learning_resources",fields:[["resource_type","Resource type","select",true,["course","lesson","video","document","link","past_question","revision"]],["exam_name","Examination name","select",true,["WAEC","NECO","JAMB","BECE","Other"]],["exam_year","Exam year","number",false],["class_level","Class level","select",false,["JSS 1","JSS 2","JSS 3","SSS 1","SSS 2","SSS 3"]],["department","Department","select",false,["","Science","Arts","Commercial","General"]],["subject_id","Subject ID (optional)","text",false],["exam_subject","Exam subject","text",false],["topic","Topic","text",false],["source_name","Source / publisher","text",false],["source_verified","Source checked / authorised","boolean",false],["access_note","Copyright / access note","textarea",false],["title","Resource title","text",true],["description","Description","textarea",false],["content","Study content / explanation","textarea",false],["resource_url","PDF / video / practice URL","url",false],["is_published","Published to students","boolean",false]]}],
    results:[{title:"Student Results",table:"student_results",readOnly:true}],
    rewards:[{title:"Rewards & Payouts",table:"rewards",fields:[["student_id","Student user ID","text",true],["session_id","Monthly session ID","text",true],["reward_type","Reward type","select",true,["cash","scholarship","gift","champion"]],["position","Position","number",false],["amount_ngn","Amount (₦)","number",false],["description","Description","textarea",false],["payout_status","Payout status","select",true,["pending","approved","paid","rejected"]]]}],
    scholarships:[{title:"Scholarship Opportunities",table:"scholarships",fields:[["title","Scholarship title","text",true],["description","Description","textarea",false],["eligibility","Eligibility rules (JSON)","textarea",false],["award_description","Award description","textarea",false],["application_opens","Application opens","date",false],["application_closes","Application closes","date",false],["is_active","Active","boolean",false]]},
      {title:"Scholarship Applications",table:"scholarship_applications",readOnly:true}],
    certificates:[{title:"Certificates",table:"certificates",updateOnly:true,fields:[["revoked_at","Revoked at (leave blank to retain)","datetime-local",false]]}],
    sessions:[{title:"Monthly Sessions",table:"monthly_sessions",fields:[["session_code","Session code","text",true],["title","Session title","text",true],["starts_on","Start date","date",true],["ends_on","End date","date",true],["monthly_fee_ngn","Monthly fee (₦)","number",true],["status","Status","select",true,["draft","published","active","closed","archived"]]]}],
    announcements:[{title:"Student Announcements",table:"notifications",fields:[["recipient_id","Recipient user ID (blank = all students)","text",false],["title","Announcement title","text",true],["message","Message","textarea",true],["category","Category","select",true,["general","academic","payment","results","rewards","urgent"]]]}],
    complaints:[{title:"Student Support Tickets",table:"support_tickets",updateOnly:true,fields:[["status","Ticket status","select",true,["open","in_progress","resolved","closed"]],["admin_response","Reply to student","textarea",false]]}],
    schools:[{title:"Schools",table:"schools",fields:[["name","School name","text",true],["address","Address","textarea",false],["state","State","text",false],["contact_name","Contact name","text",false],["contact_email","Contact email","email",false],["contact_phone","Contact phone","tel",false],["is_active","Active","boolean",false]]},
      {title:"CBT Centres",table:"cbt_centres",fields:[["school_id","Linked school ID (optional)","text",false],["name","Centre name","text",true],["address","Address","textarea",true],["state","State","text",true],["contact_phone","Contact phone","tel",false],["capacity","Capacity","number",false],["is_active","Active","boolean",false]]}],
    staff:[{title:"Administrator Memberships",table:"admin_memberships",readOnly:true}],
    security:[{title:"Audit Logs",table:"audit_logs",readOnly:true},{title:"Security Events",table:"security_events",readOnly:true}],
    settings:[{title:"System Settings",table:"system_settings",keyField:"setting_key",fields:[["setting_key","Setting key","text",true],["setting_value","Setting value (JSON)","textarea",true],["description","Description","textarea",false]]},
      {title:"Website Content",table:"website_content",fields:[["content_key","Content key","text",true],["title","Title","text",true],["body","Content","textarea",false],["media_url","Media URL","url",false],["is_published","Published","boolean",false]]}]
  };

  function adminFieldControl(field, value) {
    const [name,label,type,required,options=[]]=field;
    let control;
    if(type==="select"){
      control=document.createElement("select");
      options.forEach(option=>{const o=document.createElement("option");o.value=option;o.textContent=option||"None";control.append(o);});
      control.value=value==null?"":String(value);
    } else if(type==="textarea"){
      control=document.createElement("textarea");control.rows=3;control.value=value==null?"":(typeof value==="object"?JSON.stringify(value):String(value));
    } else {
      control=document.createElement("input");control.type=type==="boolean"?"checkbox":type;
      if(type==="boolean")control.checked=value==null?false:Boolean(value);
      else control.value=value==null?"":String(value);
    }
    control.name=name;control.required=Boolean(required);control.style.width="100%";
    return {control,label};
  }

  async function renderAdminTableSection(config) {
    const section=document.createElement("section");section.className="admin-record-card";
    const heading=document.createElement("h3");heading.textContent=config.title;section.append(heading);
    const status=document.createElement("p");status.setAttribute("role","status");
    let editingId=null;
     let editingRecord=null;
    const form=document.createElement("form");form.className="auth-form";
    const fields=config.fields||[];
    const renderForm=(record=null)=>{
      form.innerHTML="";
      editingId=record?.[config.keyField||"id"]||null;
       editingRecord=record||null;
      if(config.readOnly || (config.updateOnly && !record)){form.hidden=true;return;}
      form.hidden=false;
      fields.forEach(field=>{
        const {control,label}=adminFieldControl(field,record?.[field[0]]);
        const wrap=document.createElement("div");wrap.className="form-field";
        const lab=document.createElement("label");lab.textContent=label;wrap.append(lab,control);form.append(wrap);
      });
      const save=document.createElement("button");save.type="submit";save.className="btn btn-primary";save.textContent=editingId?"Save changes":"Add new record";
      const cancel=document.createElement("button");cancel.type="button";cancel.className="btn btn-secondary";cancel.textContent="Clear form";cancel.onclick=()=>renderForm();
      form.append(save,cancel);
    };
    renderForm();
    form.onsubmit=async event=>{
      event.preventDefault();
      const save=form.querySelector('button[type="submit"]');save.disabled=true;status.textContent="Saving…";
      try{
        const payload={};
        for(const field of fields){
          const [name,,type]=field;const el=form.elements.namedItem(name);
          let value=type==="boolean"?el.checked:el.value.trim();
          if(type==="number")value=value===""?null:Number(value);
          else if(type==="boolean")value=Boolean(value);
          else if(type==="datetime-local" && value)value=new Date(value).toISOString();
          else if(value==="")value=null;
          else if(type==="textarea" && ["options","answer_key","eligibility","setting_value"].includes(name)){if(value===null && name==="options")value=[];else if(value===null && name==="eligibility")value={};else if(value!==null){try{value=JSON.parse(value);}catch{throw new Error(name+" must contain valid JSON.");}}}
          if(field[3] && (value===null||value===""))throw new Error(field[1]+" is required.");
          payload[name]=value;
        }
        const user=(await supabaseClient.auth.getSession()).data.session.user;
        if(!editingId && ["academic_activities","question_bank_items","learning_resources","scholarships"].includes(config.table))payload.created_by=user.id;
        if(config.table==="system_settings" || config.table==="website_content")payload.updated_by=user.id;
        if(config.table==="support_tickets"){payload.updated_at=new Date().toISOString();if(Object.prototype.hasOwnProperty.call(payload,"admin_response")){payload.admin_responded_by=user.id;payload.admin_response_at=new Date().toISOString();}}
        if(config.table==="student_results" && !editingId && ["assignment_percent","test_percent","examination_percent","course_percent"].every(k=>Number.isFinite(Number(payload[k])))){
          payload.grading_scheme="tests-25-examinations-70-courses-5";
          payload.assignment_percent=0;
          payload.overall_percent=Number((Number(payload.test_percent)*0.25+Number(payload.examination_percent)*0.70+Number(payload.course_percent)*0.05).toFixed(2));
        }
        let result;
        if(config.table==="monthly_sessions"){
          result=await supabaseClient.rpc("admin_set_rseen_monthly_session",{p_session_id:editingId,p_session_code:payload.session_code,p_title:payload.title,p_starts_on:payload.starts_on,p_ends_on:payload.ends_on,p_monthly_fee_ngn:payload.monthly_fee_ngn,p_status:payload.status});
        } else if(config.table==="subject_offerings"){
          result=await supabaseClient.rpc("admin_set_rseen_subject_offering",{p_session_id:payload.session_id,p_subject_id:payload.subject_id,p_class_level:payload.class_level,p_department:payload.department,p_is_active:payload.is_active??true});
        } else {
          result=editingId?await supabaseClient.from(config.table).update(payload).eq(config.keyField||"id",editingId):await supabaseClient.from(config.table).insert(payload);
        }
        if(result.error)throw result.error;
        if(config.table==="support_tickets" && editingId && payload.admin_response && String(payload.admin_response).trim() && editingRecord?.student_id){
           const notice=await supabaseClient.from("notifications").insert({recipient_id:editingRecord.student_id,title:"RSEEN Support replied",message:"Our support team has responded to your ticket: "+String(editingRecord.subject||"Support request")+". Open Help & Support to view the reply.",category:"general"});
           if(notice.error)status.textContent="Ticket updated, but the student notification could not be sent: "+notice.error.message;
         }
         if(!status.textContent.startsWith("Ticket updated, but"))status.textContent=editingId?"Record updated.":"Record added."
        await renderAdminTableSectionRefresh();
      }catch(error){status.textContent="Could not save: "+(error.message||"Please check the fields.");}
      finally{save.disabled=false;}
    };
    section.append(form,status);
    async function renderAdminTableSectionRefresh(){
      list.innerHTML="Loading "+config.table+"…";
      try {
        const response=await supabaseClient.from(config.table).select("*").limit(100);
        if(response.error) throw response.error;
        const rows=response.data||[];
        cachedRows=rows;
        renderRows();
        status.textContent=rows.length+" record(s) loaded.";
      } catch(error) {
        cachedRows=[];
        list.innerHTML="";
        const failure=document.createElement("p");
        failure.className="admin-load-error";
        failure.setAttribute("role","alert");
        failure.textContent="Could not load "+config.title.toLowerCase()+": "+(error.message||"Please refresh and try again.");
        list.append(failure);
        status.textContent="The records could not be loaded.";
      }
      return;
      rows.forEach(row=>{
        const card=document.createElement("article");card.className="admin-record-card";
        const keys=Object.keys(row).filter(k=>!["answer_key","account_number","verification_code"].includes(k)).slice(0,6);
        keys.forEach(key=>{const p=document.createElement("p");let value=row[key];p.textContent=key.replaceAll("_"," ")+": "+(value==null?"—":typeof value==="object"?JSON.stringify(value):String(value));card.append(p);});
        const rowKey=row[config.keyField||"id"];
        if(!config.readOnly && rowKey){
          const actions=document.createElement("div");actions.className="admin-action-row";
          const edit=document.createElement("button");edit.type="button";edit.className="btn btn-secondary";edit.textContent="Edit";
          edit.onclick=()=>{renderForm(row);form.scrollIntoView({behavior:"smooth",block:"start"});};
          actions.append(edit);
          if(fields.some(f=>f[0]==="is_active")){
            const toggle=document.createElement("button");toggle.type="button";toggle.className="btn btn-secondary";toggle.textContent=row.is_active?"Deactivate":"Activate";
            toggle.onclick=async()=>{toggle.disabled=true;const update=await supabaseClient.from(config.table).update({is_active:!row.is_active}).eq("id",row.id);if(update.error){status.textContent="Update failed: "+update.error.message;toggle.disabled=false;}else await renderAdminTableSectionRefresh();};
            actions.append(toggle);
          }
          card.append(actions);
        }
        list.append(card);
      });
    }
    const tools=document.createElement("div");tools.className="admin-table-tools";
    const search=document.createElement("input");search.type="search";search.className="admin-table-search";search.placeholder="Search "+config.title.toLowerCase()+"…";search.setAttribute("aria-label","Search "+config.title);
    const exportButton=document.createElement("button");exportButton.type="button";exportButton.className="btn btn-secondary";exportButton.textContent="Export visible records (CSV)";
    const list=document.createElement("div");section.append(tools,list);tools.append(search,exportButton);
    let cachedRows=[];
    function renderRows(){
      const term=search.value.trim().toLowerCase();
      const rows=cachedRows.filter(row=>!term||Object.entries(row).some(([key,value])=>!["answer_key","account_number","verification_code","password_hash"].includes(key)&&String(value??"").toLowerCase().includes(term)));
      list.innerHTML="";
      const count=document.createElement("p");count.className="admin-record-count";count.textContent=rows.length+" of "+cachedRows.length+" record(s)";list.append(count);
      if(!rows.length){const empty=document.createElement("p");empty.textContent=cachedRows.length?"No records match your search.":"No records yet. Use the form above to add one.";list.append(empty);return;}
      rows.forEach(row=>{
        const card=document.createElement("article");card.className="admin-record-card";
        const keys=Object.keys(row).filter(k=>!["answer_key","account_number","verification_code","password_hash","private_notes"].includes(k)).slice(0,7);
        keys.forEach(key=>{const p=document.createElement("p");let value=row[key];p.textContent=key.replaceAll("_"," ")+": "+(value==null?"—":typeof value==="object"?JSON.stringify(value):String(value));card.append(p);});
        const rowKey=row[config.keyField||"id"];
        if(!config.readOnly && rowKey){
          const actions=document.createElement("div");actions.className="admin-action-row";
          const edit=document.createElement("button");edit.type="button";edit.className="btn btn-secondary";edit.textContent="Edit";
          edit.onclick=()=>{renderForm(row);form.scrollIntoView({behavior:"smooth",block:"start"});};
          actions.append(edit);
          if(fields.some(f=>f[0]==="is_active")){
            const toggle=document.createElement("button");toggle.type="button";toggle.className="btn btn-secondary";toggle.textContent=row.is_active?"Deactivate":"Activate";
            toggle.onclick=async()=>{toggle.disabled=true;const update=await supabaseClient.from(config.table).update({is_active:!row.is_active}).eq("id",row.id);if(update.error){status.textContent="Update failed: "+update.error.message;toggle.disabled=false;}else await renderAdminTableSectionRefresh();};
            actions.append(toggle);
          }
          card.append(actions);
        }
        if(config.table==="scholarship_applications" && rowKey){
          const actions=document.createElement("div");actions.className="admin-action-row";
          const currentStatus=String(row.status||"pending");
          const review=document.createElement("button");review.type="button";review.className="btn btn-secondary";review.textContent=currentStatus==="pending"?"Start review":"Mark under review";review.disabled=currentStatus!=="pending";
          review.onclick=async()=>{review.disabled=true;const user=(await supabaseClient.auth.getSession()).data.session?.user;const update=await supabaseClient.from(config.table).update({status:"under_review",reviewed_by:user?.id||null,reviewed_at:new Date().toISOString()}).eq("id",rowKey).eq("status","pending");if(update.error){status.textContent="Could not update application: "+update.error.message;review.disabled=false;}else await renderAdminTableSectionRefresh();};
          actions.append(review);
          ["approved","rejected"].forEach(decision=>{
            const button=document.createElement("button");button.type="button";button.className="btn btn-secondary";button.textContent=decision==="approved"?"Approve":"Reject";button.disabled=!["pending","under_review"].includes(currentStatus);
            button.onclick=async()=>{if(!window.confirm("Confirm "+decision+" this scholarship application?"))return;button.disabled=true;const user=(await supabaseClient.auth.getSession()).data.session?.user;const update=await supabaseClient.from(config.table).update({status:decision,reviewed_by:user?.id||null,reviewed_at:new Date().toISOString()}).eq("id",rowKey).in("status",["pending","under_review"]);if(update.error){status.textContent="Could not "+decision+" application: "+update.error.message;button.disabled=false;}else await renderAdminTableSectionRefresh();};
            actions.append(button);
          });
          const state=document.createElement("small");state.textContent="Application decision: "+currentStatus.replaceAll("_"," ");card.append(state,actions);
        }
        list.append(card);
      });
    }
    search.addEventListener("input",renderRows);
    exportButton.onclick=()=>{
      const term=search.value.trim().toLowerCase();
      const rows=cachedRows.filter(row=>!term||Object.entries(row).some(([key,value])=>!["answer_key","account_number","verification_code","password_hash"].includes(key)&&String(value??"").toLowerCase().includes(term)));
      if(!rows.length){status.textContent="There are no matching records to export.";return;}
      const keys=Object.keys(rows[0]).filter(k=>!["answer_key","account_number","verification_code","password_hash","private_notes"].includes(k));
      const quote=value=>'"'+String(value??"").replace(/"/g,'""')+'"';
      const csv=[keys.map(quote).join(","),...rows.map(row=>keys.map(key=>quote(typeof row[key]==="object"?JSON.stringify(row[key]):row[key])).join(","))].join("\r\n");
      const blob=new Blob(["\uFEFF",csv],{type:"text/csv;charset=utf-8"});
      const url=URL.createObjectURL(blob);const link=document.createElement("a");link.href=url;link.download=(config.table||"rseen-records")+"-"+new Date().toISOString().slice(0,10)+".csv";link.click();URL.revokeObjectURL(url);status.textContent=rows.length+" record(s) exported.";
    };
    await renderAdminTableSectionRefresh();
    return section;
  }

  async function renderAdminCoursesPanel(){
    panelContent.innerHTML="";const intro=document.createElement("p");intro.textContent="Create and publish lessons, courses, notes, videos and revision materials for a specific class, department and subject. Published changes are shared across student devices.";panelContent.append(intro);
    const card=document.createElement("section");card.className="admin-record-card rseen-course-manager";const h=document.createElement("h3");h.textContent="Course & Resource Publisher";card.append(h);
    const form=document.createElement("form");form.className="auth-form";const status=document.createElement("p");status.setAttribute("role","status");const fields={};
    function field(k,label,type,required,opts){const w=document.createElement("div");w.className="form-field";const l=document.createElement("label");l.textContent=label;let x;if(type==="select"){x=document.createElement("select");opts.forEach(([v,t])=>{const o=document.createElement("option");o.value=v;o.textContent=t;x.append(o);});}else if(type==="textarea"){x=document.createElement("textarea");x.rows=k==="content"?8:3;}else{x=document.createElement("input");x.type=type;}x.name=k;x.required=!!required;w.append(l,x);form.append(w);fields[k]=x;return x;}
    const type=field("resource_type","Content type","select",true,[["course","Daily course"],["lesson","Lesson / topic"],["study_guide","Textbook / storybook / study guide"]]);
    const level=field("class_level","Class level","select",true,["JSS 1","JSS 2","JSS 3","SSS 1","SSS 2","SSS 3"].map(x=>[x,x]));
    const dept=field("department","Department","select",false,[["","All / not applicable"],["General","All departments"],["Arts","Arts"],["Commercial","Commercial"],["Science","Science"]]);
    const subject=field("subject_id","Subject","select",false,[["","All subjects"]]);field("library_category","Library section","select",true,[["textbook","Textbooks"],["story","Storybooks"],["funny","Funny stories"],["emotional","Emotional stories"],["motivational","Motivational reading"],["biography","Biographies & role models"],["fiction","Fiction & adventures"],["life_skills","Life skills"],["science","Science & discovery"],["general","General knowledge"],["exam_revision","Exam revision"]]);field("author_name","Author / publisher","text");field("reading_level","Reading level","text");field("is_featured","Feature this resource","select",true,[["false","Standard resource"],["true","Featured resource"]]);field("title","Title","text",true);field("topic","Topic / unit","text");field("unit_number","Unit number","number");field("lesson_order","Lesson order","number");field("estimated_minutes","Estimated minutes","number");field("learning_objectives","Learning objectives","textarea");field("description","Short description","textarea");field("content_format","Content format","select",false,[["text","Written lesson"],["video","Video"],["pdf","PDF"],["mixed","Mixed"]]);field("content","Lesson content / notes","textarea");field("resource_url","PDF / video / external URL","url");
    const published=field("is_published","Publication","select",true,[["false","Save as draft"],["true","Publish now"]]);
    const save=document.createElement("button");save.type="submit";save.className="btn btn-primary";save.textContent="Save resource";const clear=document.createElement("button");clear.type="button";clear.className="btn btn-secondary";clear.textContent="Clear";form.append(save,clear,status);card.append(form);
    const list=document.createElement("div");list.className="rseen-course-list";card.append(list);panelContent.append(card);let editId=null,rows=[];
    async function loadSubjects(){const [s,o]=await Promise.all([supabaseClient.from("subjects").select("id,name").order("name"),supabaseClient.from("subject_offerings").select("subject_id,class_level,department").eq("is_active",true)]);if(s.error||o.error)throw(s.error||o.error);const ids=new Set((o.data||[]).filter(x=>x.class_level===level.value&&(!x.department||!dept.value||x.department===dept.value||x.department==="General")).map(x=>x.subject_id));subject.innerHTML="";const blank=document.createElement("option");blank.value="";blank.textContent="All subjects";subject.append(blank);(s.data||[]).filter(x=>ids.has(x.id)).forEach(x=>{const op=document.createElement("option");op.value=x.id;op.textContent=x.name;subject.append(op);});}
    level.onchange=()=>loadSubjects().catch(e=>status.textContent=e.message);dept.onchange=()=>loadSubjects().catch(e=>status.textContent=e.message);
    function reset(){form.reset();editId=null;save.textContent="Save resource";loadSubjects().catch(e=>status.textContent=e.message);}clear.onclick=reset;
    form.onsubmit=async e=>{e.preventDefault();save.disabled=true;status.textContent="Saving…";try{const p={resource_type:type.value,class_level:level.value,department:dept.value||null,subject_id:subject.value||null,library_category:fields.library_category.value,author_name:fields.author_name.value.trim()||null,reading_level:fields.reading_level.value.trim()||null,is_featured:fields.is_featured.value==="true",title:fields.title.value.trim(),topic:fields.topic.value.trim()||null,unit_number:fields.unit_number.value?Number(fields.unit_number.value):null,lesson_order:fields.lesson_order.value?Number(fields.lesson_order.value):null,estimated_minutes:fields.estimated_minutes.value?Number(fields.estimated_minutes.value):null,learning_objectives:fields.learning_objectives.value.trim()||null,description:fields.description.value.trim()||null,content_format:fields.content_format.value||"text",content:fields.content.value.trim()||null,resource_url:fields.resource_url.value.trim()||null,is_published:published.value==="true",updated_at:new Date().toISOString()};if(p.resource_url){const u=new URL(p.resource_url);if(!["https:","http:"].includes(u.protocol))throw Error("Use a valid HTTP or HTTPS URL.");}let r;if(editId)r=await supabaseClient.from("learning_resources").update(p).eq("id",editId);else{p.created_by=(await supabaseClient.auth.getSession()).data.session.user.id;r=await supabaseClient.from("learning_resources").insert(p);}if(r.error)throw r.error;status.textContent=p.is_published?"Published. Students in the selected class and subject can now access it.":"Draft saved; it is hidden from students.";reset();await refresh();}catch(err){status.textContent="Save failed: "+err.message;}finally{save.disabled=false;}};
    async function refresh(){list.innerHTML="<p>Loading…</p>";const r=await supabaseClient.from("learning_resources").select("id,title,resource_type,class_level,department,topic,library_category,author_name,is_featured,is_published").is("exam_name",null).order("updated_at",{ascending:false}).limit(150);if(r.error){list.textContent=r.error.message;return;}rows=r.data||[];list.innerHTML="";const search=document.createElement("input");search.placeholder="Search saved courses and resources";search.type="search";const filter=document.createElement("select");[["all","All"],["true","Published"],["false","Drafts"]].forEach(([v,t])=>{const o=document.createElement("option");o.value=v;o.textContent=t;filter.append(o);});const out=document.createElement("div");function draw(){out.innerHTML="";rows.filter(x=>(filter.value==="all"||String(x.is_published)===filter.value)&&(!search.value||[x.title,x.topic,x.class_level,x.department,x.resource_type,x.library_category,x.author_name].join(" ").toLowerCase().includes(search.value.toLowerCase()))).forEach(x=>{const c=document.createElement("article");c.className="rseen-course-row";const t=document.createElement("strong");t.textContent=x.title;const m=document.createElement("p");m.textContent=[x.library_category,x.author_name,x.resource_type,x.class_level,x.department,x.topic,x.is_featured?"Featured":"",x.is_published?"Published":"Draft"].filter(Boolean).join(" · ");const actions=document.createElement("div");actions.className="admin-action-row";const ed=document.createElement("button");ed.className="btn btn-secondary";ed.type="button";ed.textContent="Edit";ed.onclick=async()=>{const got=await supabaseClient.from("learning_resources").select("*").eq("id",x.id).single();if(got.error){status.textContent=got.error.message;return;}const v=got.data;editId=x.id;dept.value=v.department||"";await loadSubjects();Object.entries(fields).forEach(([k,el])=>{if(v[k]!==null&&v[k]!==undefined)el.value=String(v[k]);});subject.value=v.subject_id||"";published.value=String(v.is_published);save.textContent="Save changes";form.scrollIntoView({behavior:"smooth"});};const toggle=document.createElement("button");toggle.className="btn btn-secondary";toggle.type="button";toggle.textContent=x.is_published?"Unpublish":"Publish";toggle.onclick=async()=>{const u=await supabaseClient.from("learning_resources").update({is_published:!x.is_published,updated_at:new Date().toISOString()}).eq("id",x.id);if(u.error)status.textContent=u.error.message;else await refresh();};actions.append(ed,toggle);c.append(t,m,actions);out.append(c);});}search.oninput=draw;filter.onchange=draw;list.append(search,filter,out);draw();}
    await loadSubjects();await refresh();
  }

  async function renderAdminExternalExamPanel(){
    panelContent.innerHTML="";const intro=document.createElement("p");intro.textContent="RSEEN ADMINISTRATION · Build a trusted external-exam library for WAEC, NECO, JAMB, BECE and other recognised examinations. Organise each item by class, department, subject, topic and year. Only upload or link materials you are authorised to share.";panelContent.append(intro);
    const form=document.createElement("form");form.className="auth-form admin-record-card";const heading=document.createElement("h3");heading.textContent="Publish External Exam Resource";form.append(heading);const f={};
    function field(k,label,type="text",required=false,opts=[]){const w=document.createElement("div");w.className="form-field";const l=document.createElement("label");l.textContent=label;let x;if(type==="select"){x=document.createElement("select");opts.forEach(([v,t])=>{const o=document.createElement("option");o.value=v;o.textContent=t;x.append(o);});}else if(type==="textarea"){x=document.createElement("textarea");x.rows=4;}else if(type==="checkbox"){x=document.createElement("input");x.type="checkbox";}else{x=document.createElement("input");x.type=type;}x.required=!!required;w.append(l,x);form.append(w);f[k]=x;return x;}
    const targetLevel=field("class_level","Target class","select",true,[["JSS 3","JSS 3"],["SSS 3","SSS 3"]]);const exam=field("exam_name","Examination","select",true,[]);function updateExamChoices(){exam.innerHTML="";const choices=targetLevel.value==="JSS 3"?[["BECE","BECE"]]:[["WAEC","WAEC"],["NECO","NECO"],["JAMB","JAMB / UTME"]];choices.forEach(([v,t])=>{const o=document.createElement("option");o.value=v;o.textContent=t;exam.append(o);});}targetLevel.addEventListener("change",updateExamChoices);updateExamChoices();const type=field("resource_type","Material type","select",true,[["external_exam","External exam resource"]]);field("department","Department","select",false,[["","All / not applicable"],["Arts","Arts"],["Commercial","Commercial"],["Science","Science"],["General","General"]]);field("title","Resource title","text",true);field("exam_year","Past-question year","number");field("exam_subject","Exam subject","text");field("topic","Topic / paper section","text");field("source_name","Source / publisher","text");field("source_verified","Source checked by RSEEN","checkbox");field("description","Description / learning objective","textarea");field("content","Written lesson / guidance","textarea");field("resource_url","PDF, video or source URL","url");field("access_note","Copyright / access note","textarea");const published=field("is_published","Publication status","select",true,[["false","Save draft"],["true","Publish to students"]]);const save=document.createElement("button");save.type="submit";save.className="btn btn-primary";save.textContent="Save resource";const clear=document.createElement("button");clear.type="button";clear.className="btn btn-secondary";clear.textContent="Clear";const status=document.createElement("p");status.setAttribute("role","status");form.append(save,clear,status);panelContent.append(form);let editId=null;
    clear.onclick=()=>{form.reset();editId=null;save.textContent="Save resource";};
    form.onsubmit=async e=>{e.preventDefault();save.disabled=true;status.textContent="Saving…";try{const p={exam_name:exam.value,resource_type:type.value,class_level:f.class_level.value||null,department:f.department.value||null,title:f.title.value.trim(),exam_year:f.exam_year.value?Number(f.exam_year.value):null,exam_subject:f.exam_subject.value.trim()||null,topic:f.topic.value.trim()||null,source_name:f.source_name.value.trim()||null,source_verified:f.source_verified.checked,description:f.description.value.trim()||null,content:f.content.value.trim()||null,resource_url:f.resource_url.value.trim()||null,access_note:f.access_note.value.trim()||null,is_published:published.value==="true",updated_at:new Date().toISOString()};if(p.exam_year&&(p.exam_year<1980||p.exam_year>new Date().getFullYear()+1))throw Error("Enter a valid year.");if(p.resource_url&&!["https:","http:"].includes(new URL(p.resource_url).protocol))throw Error("Use a valid HTTP or HTTPS URL.");let result;if(editId)result=await supabaseClient.from("learning_resources").update(p).eq("id",editId);else{p.created_by=(await supabaseClient.auth.getSession()).data.session.user.id;result=await supabaseClient.from("learning_resources").insert(p);}if(result.error)throw result.error;status.textContent=p.is_published?"Resource published for matching students.":"Draft saved; students cannot see it yet.";form.reset();editId=null;save.textContent="Save resource";await refresh();}catch(error){status.textContent="Could not save: "+error.message;}finally{save.disabled=false;}};
    const list=document.createElement("div");list.className="rseen-course-list";panelContent.append(list);
    async function refresh(){list.innerHTML="<p>Loading external exam library…</p>";const r=await supabaseClient.from("learning_resources").select("id,exam_name,resource_type,class_level,department,title,exam_year,exam_subject,topic,source_name,source_verified,is_published").not("exam_name","is",null).order("updated_at",{ascending:false}).limit(300);if(r.error){list.textContent="Could not load: "+r.error.message;return;}list.innerHTML="";const search=document.createElement("input");search.type="search";search.placeholder="Search exam, title, class or subject";const filter=document.createElement("select");[["all","All resources"],["true","Published"],["false","Drafts"]].forEach(([v,t])=>{const o=document.createElement("option");o.value=v;o.textContent=t;filter.append(o);});const rows=document.createElement("div");function draw(){rows.innerHTML="";r.data.filter(x=>(filter.value==="all"||String(x.is_published)===filter.value)&&(!search.value||[x.exam_name,x.title,x.class_level,x.department,x.exam_subject,x.topic].join(" ").toLowerCase().includes(search.value.toLowerCase()))).forEach(x=>{const c=document.createElement("article");c.className="rseen-course-row";const title=document.createElement("strong");title.textContent=x.exam_name+" · "+x.title;const meta=document.createElement("p");meta.textContent=[x.resource_type,x.class_level,x.department,x.exam_subject,x.exam_year,x.topic,x.source_name,x.source_verified?"Source checked":"Source not checked",x.is_published?"Published":"Draft"].filter(Boolean).join(" · ");const actions=document.createElement("div");actions.className="admin-action-row";const edit=document.createElement("button");edit.type="button";edit.className="btn btn-secondary";edit.textContent="Edit";edit.onclick=async()=>{const full=await supabaseClient.from("learning_resources").select("*").eq("id",x.id).single();if(full.error){status.textContent=full.error.message;return;}const v=full.data;editId=x.id;Object.entries(f).forEach(([k,el])=>{if(k==="source_verified")el.checked=!!v[k];else if(v[k]!==null&&v[k]!==undefined)el.value=String(v[k]);});published.value=String(v.is_published);save.textContent="Save changes";form.scrollIntoView({behavior:"smooth"});};const toggle=document.createElement("button");toggle.type="button";toggle.className="btn btn-secondary";toggle.textContent=x.is_published?"Unpublish":"Publish";toggle.onclick=async()=>{toggle.disabled=true;const u=await supabaseClient.from("learning_resources").update({is_published:!x.is_published,updated_at:new Date().toISOString()}).eq("id",x.id);if(u.error)status.textContent=u.error.message;else await refresh();toggle.disabled=false;};actions.append(edit,toggle);c.append(title,meta,actions);rows.append(c);});}search.oninput=draw;filter.onchange=draw;list.append(search,filter,rows);draw();}
    await refresh();
  }

  async function renderAdminManager(panel) {
    panelContent.innerHTML="";
    const configs=ADMIN_MANAGER_CONFIG[panel.id];
    if(!configs){renderMessage("This panel does not yet have a safe management workflow.");return;}
    const intro=document.createElement("p");intro.textContent="Changes here are saved to the secure RSEEN database. Only authorised administrators can manage these records.";panelContent.append(intro);
    for(const config of configs){
      const section=await renderAdminTableSection(config);
      panelContent.append(section);
    }
  }

  async function renderAdminGiftAwardsPanel() {
    panelContent.innerHTML = "<p>Loading winners and gift records…</p>";
    const [studentResult, sessionResult, giftResult] = await Promise.all([
      supabaseClient.rpc("admin_list_rseen_students"),
      supabaseClient.from("monthly_sessions").select("id,title,starts_on,ends_on").order("starts_on",{ascending:false}).limit(36),
      supabaseClient.from("rewards").select("id,student_id,session_id,reward_type,position,amount_ngn,description,payout_status,created_at,award_published,winner_name,winner_student_code,winner_class_level,score_percent,gift_receipt_status,gift_confirmed_at,gift_issue_reported_at").eq("reward_type","gift").order("created_at",{ascending:false}).limit(300)
    ]);
    if(studentResult.error || sessionResult.error || giftResult.error) {
      panelContent.innerHTML = "";
      renderMessage("Gift Awards could not load: "+(studentResult.error||sessionResult.error||giftResult.error).message);
      return;
    }
    const issueResult=await supabaseClient.from("reward_delivery_issues").select("reward_id,issue_note,reported_at");
    if(issueResult.error){renderMessage("Gift award records loaded, but private winner reports could not be loaded: "+issueResult.error.message);return;}
    const students=studentResult.data||[], sessions=sessionResult.data||[], gifts=giftResult.data||[];
    const studentMap=new Map(students.map(s=>[s.user_id,s]));
    const sessionMap=new Map(sessions.map(s=>[s.id,s]));
    const issueMap=new Map((issueResult.data||[]).map(x=>[x.reward_id,x]));
    panelContent.innerHTML="";
    const intro=document.createElement("p");
    intro.textContent="Recognise verified monthly winners in one place. Choose the student and session, record the gift, then track approval and delivery. Confirm the approved Results & Rankings panel before issuing an award.";
    panelContent.append(intro);
    const form=document.createElement("form");form.className="auth-form admin-record-card";
    const title=document.createElement("h3");title.textContent="Create a winner's gift";
    const field=(labelText,control)=>{const wrap=document.createElement("div");wrap.className="form-field";const label=document.createElement("label");label.textContent=labelText;wrap.append(label,control);form.append(wrap);};
    const session=document.createElement("select");session.required=true;
    const sessionDefault=document.createElement("option");sessionDefault.value="";sessionDefault.textContent="Select monthly session";session.append(sessionDefault);
    sessions.forEach(s=>{const o=document.createElement("option");o.value=s.id;o.textContent=s.title||"Monthly session";session.append(o);});
    const student=document.createElement("select");student.required=true;
    const studentSearch=document.createElement("input");studentSearch.type="search";studentSearch.placeholder="Search winner by full name or student ID…";studentSearch.setAttribute("aria-label","Search winning student by full name or student ID");studentSearch.autocomplete="off";
    studentSearch.addEventListener("input",()=>{const term=studentSearch.value.trim().toLocaleLowerCase();[...student.options].forEach((option,index)=>{option.hidden=index!==0&&!!term&&!option.textContent.toLocaleLowerCase().includes(term);});if(student.selectedOptions[0]?.hidden)student.value="";});
    const studentDefault=document.createElement("option");studentDefault.value="";studentDefault.textContent="Select winning student";student.append(studentDefault);
    students.forEach(s=>{const o=document.createElement("option");o.value=s.user_id;o.textContent=(s.full_name||"Student")+" · "+(s.student_code||s.email||"No code")+" · "+(s.class_level||"Class not set");student.append(o);});
    const position=document.createElement("input");position.type="number";position.min="1";position.max="999";position.placeholder="e.g. 1 for first position";
    const giftName=document.createElement("input");giftName.type="text";giftName.required=true;giftName.maxLength=120;giftName.placeholder="e.g. Champion gift / School bag";
    const amount=document.createElement("input");amount.type="number";amount.min="0";amount.step="1";amount.placeholder="Optional value in naira";
    const details=document.createElement("textarea");details.rows=3;details.maxLength=1000;details.placeholder="Gift details, reason or congratulatory message";
    const publishWrap=document.createElement("label");publishWrap.className="form-field";const publish=document.createElement("input");publish.type="checkbox";publish.checked=true;publish.defaultChecked=true;publish.style.width="auto";publish.style.marginRight="8px";publishWrap.append(publish,document.createTextNode("Publish this award in the Gift & Prize panel for all students to see"));
    field("Monthly session",session);field("Find winning student",studentSearch);field("Winning student",student);field("Winning position (optional)",position);field("Gift / award name",giftName);field("Gift amount / value in naira (optional)",amount);field("Description or congratulatory message (optional)",details);form.append(publishWrap);
    const submit=document.createElement("button");submit.type="submit";submit.className="btn btn-primary";submit.textContent="Create gift award";
    const status=document.createElement("p");status.setAttribute("role","status");status.setAttribute("aria-live","polite");
    form.prepend(title);form.append(submit,status);panelContent.append(form);
    form.onsubmit=async e=>{
      e.preventDefault();
      const selected=studentMap.get(student.value);
      if(!selected||!session.value){status.textContent="Choose a session and a student.";return;}
      submit.disabled=true;status.textContent="Checking the student’s official result…";
      const resultCheck=await supabaseClient.from("student_results").select("overall_percent,position,finalized").eq("student_id",student.value).eq("session_id",session.value).eq("finalized",true).order("finalized_at",{ascending:false}).limit(1).maybeSingle();
      if(resultCheck.error){status.textContent="Could not verify the official result: "+resultCheck.error.message;submit.disabled=false;return;}
      if(publish.checked&&!resultCheck.data){status.textContent="This award cannot be published yet because the student has no finalized result for the selected session. Finalize the result first, or save it as an unpublished draft.";submit.disabled=false;return;}
      const officialScore=resultCheck.data?.overall_percent===null||resultCheck.data?.overall_percent===undefined?null:Number(resultCheck.data.overall_percent);
      status.textContent="Saving gift award…";
      const saved=await supabaseClient.from("rewards").insert({
        student_id:student.value,session_id:session.value,reward_type:"gift",
        position:position.value?Number(position.value):(resultCheck.data?.position??null),
        amount_ngn:amount.value?Number(amount.value):null,
        description:[giftName.value.trim(),details.value.trim()].filter(Boolean).join(" — "),
        payout_status:publish.checked?"approved":"pending",
        award_published:publish.checked,
        winner_name:selected.full_name||selected.email||"RSEEN Student",
        winner_student_code:selected.student_code||null,
        winner_class_level:selected.class_level||null,
        score_percent:officialScore
      }).select("id").single();
      if(saved.error){status.textContent="Gift award was not saved: "+saved.error.message;submit.disabled=false;return;}
      status.textContent="Gift award created for "+(selected.full_name||"the selected student")+".";
      form.reset();await loadGiftRows();submit.disabled=false;
    };
    const divider=document.createElement("hr");panelContent.append(divider);
    const listHeading=document.createElement("h3");listHeading.textContent="Gift awards register";panelContent.append(listHeading);
    const search=document.createElement("input");search.type="search";search.className="admin-table-search";search.placeholder="Search student, gift, session or status…";search.style.width="100%";panelContent.append(search);
    const list=document.createElement("div");list.className="admin-student-list";panelContent.append(list);
    async function loadGiftRows(){
      const refreshed=await supabaseClient.from("rewards").select("id,student_id,session_id,reward_type,position,amount_ngn,description,payout_status,created_at,award_published,winner_name,winner_student_code,winner_class_level,score_percent,gift_receipt_status,gift_confirmed_at,gift_issue_reported_at").eq("reward_type","gift").order("created_at",{ascending:false}).limit(300);
      if(refreshed.error){list.textContent="Could not refresh gift records: "+refreshed.error.message;return;}
      gifts.splice(0,gifts.length,...(refreshed.data||[]));
      const privateIssues=await supabaseClient.from("reward_delivery_issues").select("reward_id,issue_note,reported_at");
      if(privateIssues.error){list.textContent="Gift awards refreshed, but private winner reports could not be loaded: "+privateIssues.error.message;return;}
      issueMap.clear();(privateIssues.data||[]).forEach(x=>issueMap.set(x.reward_id,x));renderGiftRows();
    }
    function renderGiftRows(){
      list.innerHTML="";
      const term=search.value.trim().toLowerCase();
      const rows=gifts.filter(g=>{const s=studentMap.get(g.student_id)||{};const se=sessionMap.get(g.session_id)||{};return [s.full_name,s.email,s.student_code,s.class_level,se.title,g.description,g.payout_status,g.position].join(" ").toLowerCase().includes(term);});
      const count=document.createElement("p");count.textContent=rows.length+" gift award(s)";list.append(count);
      if(!rows.length){const empty=document.createElement("p");empty.textContent="No gift awards yet. Create the first award above.";list.append(empty);return;}
      rows.forEach(g=>{
        const s=studentMap.get(g.student_id)||{},se=sessionMap.get(g.session_id)||{};
        const card=document.createElement("article");card.className="admin-record-card";
        const h=document.createElement("h4");h.textContent=g.winner_name||s.full_name||s.email||"Student";card.append(h);
        const info=document.createElement("p");info.textContent=(g.winner_student_code||s.student_code||"No student code")+" · "+(g.winner_class_level||s.class_level||"Class not set")+(g.position?" · Position "+g.position:"");card.append(info);
        const score=document.createElement("p");score.textContent="Official finalized score: "+(g.score_percent===null||g.score_percent===undefined?"Not recorded":Number(g.score_percent).toFixed(2)+"%");card.append(score);
        const gift=document.createElement("p");gift.textContent="Gift: "+(g.description||"Gift award");card.append(gift);
        const meta=document.createElement("p");meta.textContent=(se.title||"Session")+(g.amount_ngn!==null?" · Estimated value ₦"+Number(g.amount_ngn).toLocaleString("en-NG"):"")+" · Created "+new Date(g.created_at).toLocaleDateString();card.append(meta);
        const state=document.createElement("p");state.textContent="Award status: "+String(g.payout_status).toUpperCase()+" · "+(g.award_published?"Visible to all students":"Not published to students");card.append(state);
        const receiptStatus=g.gift_receipt_status||"awaiting_confirmation";
        const receipt=document.createElement("p");receipt.textContent="Winner confirmation: "+(receiptStatus==="confirmed"?"GIFT RECEIVED & CONFIRMED":receiptStatus==="issue_reported"?"WINNER REPORTED A PROBLEM":"AWAITING WINNER CONFIRMATION")+(g.gift_confirmed_at?" · Confirmed "+new Date(g.gift_confirmed_at).toLocaleString("en-NG"):"")+(g.gift_issue_reported_at?" · Reported "+new Date(g.gift_issue_reported_at).toLocaleString("en-NG"):"");card.append(receipt);
        const privateIssue=issueMap.get(g.id);if(privateIssue){const issue=document.createElement("p");issue.textContent="Private winner report: "+privateIssue.issue_note+" · "+new Date(privateIssue.reported_at).toLocaleString("en-NG");card.append(issue);}
        if(g.payout_status==="pending"||g.payout_status==="approved"){
          const actions=document.createElement("div");actions.className="admin-action-row";
          const next=document.createElement("button");next.type="button";next.className="btn btn-primary";next.textContent=g.payout_status==="pending"?"Approve gift":"Mark gift delivered";
          next.onclick=async()=>{if(!window.confirm(g.payout_status==="pending"?"Approve this gift award?":"Confirm that this gift has been handed to the student?"))return;next.disabled=true;const newStatus=g.payout_status==="pending"?"approved":"paid";const upd=await supabaseClient.from("rewards").update({payout_status:newStatus}).eq("id",g.id);if(upd.error){state.textContent="Could not update: "+upd.error.message;next.disabled=false;return;}g.payout_status=newStatus;state.textContent="Status: "+newStatus.toUpperCase();actions.remove();};
          actions.append(next);card.append(actions);
        }
        list.append(card);
      });
    }
    search.addEventListener("input",renderGiftRows);renderGiftRows();
    addRseenListSearch(list,"Search gift awards by winner full name or student ID…");
  }

  async function renderAdminStudents() {
    panelContent.innerHTML="<p>Loading complete student records…</p>";
    const result=await supabaseClient.rpc("admin_list_rseen_students");
    if(result.error){renderMessage("Unable to load complete student records: "+result.error.message);return;}
    const students=result.data||[];
    const bankResult=students.length?await supabaseClient.from("student_bank_details").select("student_id,bank_name,account_name,account_number").in("student_id",students.map(s=>s.user_id)): {data:[],error:null};
    if(bankResult.error){renderMessage("Student profiles loaded, but bank details could not be loaded: "+bankResult.error.message);return;}
    const bankByStudent=new Map((bankResult.data||[]).map(b=>[b.student_id,b]));
    students.forEach(student=>{student.bank_details=bankByStudent.get(student.user_id)||null;});
    const today=new Date().toISOString().slice(0,10);
    const currentSession=await supabaseClient.from("monthly_sessions").select("id,title,ends_on").lte("starts_on",today).gte("ends_on",today).order("starts_on",{ascending:false}).limit(1).maybeSingle();
    if(currentSession.error){renderMessage("Student records loaded, but current subject selections could not be checked: "+currentSession.error.message);return;}
    const selectionResult=currentSession.data&&students.length?await supabaseClient.from("subject_selections").select("student_id,subject_offerings!inner(subjects(name))").eq("session_id",currentSession.data.id).in("student_id",students.map(s=>s.user_id)):{data:[],error:null};
    if(selectionResult.error){renderMessage("Student records loaded, but current subject selections could not be loaded: "+selectionResult.error.message);return;}
    const subjectsByStudent=new Map();
    (selectionResult.data||[]).forEach(row=>{const list=subjectsByStudent.get(row.student_id)||[];list.push(row.subject_offerings?.subjects?.name||"Subject");subjectsByStudent.set(row.student_id,list);});
    students.forEach(student=>{student.selected_subjects=subjectsByStudent.get(student.user_id)||[];});
    panelContent.innerHTML="";
    const intro=document.createElement("p");
    intro.textContent=students.length+" student account(s). Select a student to review their full registration profile, update class/contact details, send a secure password-reset email, or open/suspend access.";
    const search=document.createElement("input");search.type="search";search.placeholder="Search by name, email, student code, class or phone…";search.className="admin-table-search";search.style.width="100%";
    const list=document.createElement("div");list.className="admin-student-list";
    const status=document.createElement("p");status.setAttribute("role","status");
    panelContent.append(intro,search,status,list);
    function renderRows(){
      const term=search.value.trim().toLowerCase();list.innerHTML="";
      const rows=students.filter(s=>[s.full_name,s.email,s.student_code,s.class_level,s.department,s.phone,s.school_name,s.bank_details?.bank_name,s.bank_details?.account_name,s.bank_details?.account_number].join(" ").toLowerCase().includes(term));
      const count=document.createElement("p");count.textContent=rows.length+" matching student(s)";list.append(count);
      rows.forEach(student=>{
        const card=document.createElement("article");card.className="admin-record-card admin-student-card";
        const head=document.createElement("div");head.className="admin-student-head";
        if(student.avatar_url){const img=document.createElement("img");img.src=student.avatar_url;img.alt=(student.full_name||"Student")+" profile picture";img.className="admin-student-avatar";head.append(img);}
        else{const avatar=document.createElement("div");avatar.className="admin-student-avatar admin-student-avatar-empty";avatar.textContent=(student.full_name||"S").trim().charAt(0).toUpperCase();head.append(avatar);}
        const identity=document.createElement("div");const name=document.createElement("strong");name.textContent=student.full_name||"Unnamed student";const code=document.createElement("p");code.textContent=(student.student_code||"No student code")+" · "+(student.class_level||"Class not set")+(student.department?" · "+student.department:"");identity.append(name,code);head.append(identity);card.append(head);
        const details=document.createElement("div");details.className="admin-student-details";
        [["Email",student.email],["Phone",student.phone],["School",student.school_name],["Bank",student.bank_details?.bank_name],["Account name",student.bank_details?.account_name],["Account number",student.bank_details?.account_number],["Current session subjects",student.selected_subjects?.join(", ")||"Not selected"],["Admission year",student.admission_year],["Registered",student.registered_at?new Date(student.registered_at).toLocaleString():"—"],["Email verified",student.email_confirmed_at?"Yes":"Not yet"],["Last sign-in",student.last_sign_in_at?new Date(student.last_sign_in_at).toLocaleString():"No sign-in recorded"],["Bank name",student.bank_name||student.bank_details?.bank_name||"Not provided"],["Account name",student.account_name||student.bank_details?.account_name||"Not provided"],["Account number",student.account_number||student.bank_details?.account_number||"Not provided"],["Account status",student.account_status||"active"]].forEach(([label,value])=>{const p=document.createElement("p");const b=document.createElement("b");b.textContent=label+": ";p.append(b,document.createTextNode(value==null||value===""?"—":String(value)));details.append(p);});
        card.append(details);
        const actions=document.createElement("div");actions.className="admin-action-row";
        const edit=document.createElement("button");edit.type="button";edit.className="btn btn-secondary";edit.textContent="Edit student details";
        const reset=document.createElement("button");reset.type="button";reset.className="btn btn-secondary";reset.textContent="Send password reset";
        const toggle=document.createElement("button");toggle.type="button";toggle.className="btn btn-primary";toggle.textContent=student.account_status==="suspended"?"Reopen account":"Close account";
        actions.append(edit,reset,toggle);card.append(actions);
        const editor=document.createElement("form");editor.className="auth-form admin-student-editor";editor.hidden=true;
        const makeField=(labelText,value,type="text")=>{const wrap=document.createElement("div");wrap.className="form-field";const label=document.createElement("label");label.textContent=labelText;const input=document.createElement("input");input.type=type;input.value=value??"";input.maxLength=160;wrap.append(label,input);editor.append(wrap);return input;};
        const fullName=makeField("Full name",student.full_name);const phone=makeField("Phone number",student.phone,"tel");const school=makeField("School name",student.school_name);
        const classWrap=document.createElement("div");classWrap.className="form-field";const classLabel=document.createElement("label");classLabel.textContent="Academic level";const level=document.createElement("select");["JSS 1","JSS 2","JSS 3","SSS 1","SSS 2","SSS 3"].forEach(v=>{const o=document.createElement("option");o.value=v;o.textContent=v;level.append(o);});level.value=student.class_level||"JSS 1";classWrap.append(classLabel,level);editor.append(classWrap);
        const deptWrap=document.createElement("div");deptWrap.className="form-field";const deptLabel=document.createElement("label");deptLabel.textContent="SSS department";const dept=document.createElement("select");["","Science","Arts","Commercial"].forEach(v=>{const o=document.createElement("option");o.value=v;o.textContent=v||"Not applicable";dept.append(o);});dept.value=student.department||"";deptWrap.append(deptLabel,dept);editor.append(deptWrap);
        level.addEventListener("change",()=>{deptWrap.hidden=!level.value.startsWith("SSS");});deptWrap.hidden=!level.value.startsWith("SSS");
        const save=document.createElement("button");save.type="submit";save.className="btn btn-primary";save.textContent="Save student details";const cancel=document.createElement("button");cancel.type="button";cancel.className="btn btn-secondary";cancel.textContent="Cancel";cancel.onclick=()=>editor.hidden=true;const editStatus=document.createElement("p");editStatus.setAttribute("role","status");editor.append(save,cancel,editStatus);card.append(editor);
        edit.onclick=()=>{editor.hidden=!editor.hidden;};
        editor.onsubmit=async e=>{e.preventDefault();if(level.value.startsWith("SSS")&&!dept.value){editStatus.textContent="Choose the student's SSS department.";return;}save.disabled=true;editStatus.textContent="Saving changes…";
          const p=await supabaseClient.from("profiles").update({full_name:fullName.value.trim(),phone:phone.value.trim()||null,updated_at:new Date().toISOString()}).eq("id",student.user_id);
          const sp=p.error?{error:p.error}:await supabaseClient.from("student_profiles").update({class_level:level.value,department:level.value.startsWith("SSS")?dept.value:null,school_name:school.value.trim()||null,updated_at:new Date().toISOString()}).eq("user_id",student.user_id);
          if(p.error||sp.error){editStatus.textContent="Could not save: "+(p.error||sp.error).message;save.disabled=false;return;}
          student.full_name=fullName.value.trim();student.phone=phone.value.trim();student.school_name=school.value.trim();student.class_level=level.value;student.department=level.value.startsWith("SSS")?dept.value:null;name.textContent=student.full_name;code.textContent=(student.student_code||"No student code")+" · "+student.class_level+(student.department?" · "+student.department:"");editStatus.textContent="Student details updated.";save.disabled=false;
        };
        reset.onclick=async()=>{if(!student.email){status.textContent="This student has no email address recorded.";return;}if(!window.confirm("Send a secure password-reset email to "+student.email+"? The current password will not be shown or changed by the administrator."))return;reset.disabled=true;const sent=await supabaseClient.auth.resetPasswordForEmail(student.email,{redirectTo:window.location.origin+"/?rseen-recovery=1&portal=student"});status.textContent=sent.error?"Password reset email could not be sent: "+sent.error.message:"Secure password-reset email sent to "+student.email+".";reset.disabled=false;};
        toggle.onclick=async()=>{const next=student.account_status==="suspended"?"active":"suspended";if(!window.confirm((next==="active"?"Reopen":"Suspend")+" access for "+(student.full_name||student.email)+"?"))return;toggle.disabled=true;const saved=await supabaseClient.from("profiles").update({account_status:next,updated_at:new Date().toISOString()}).eq("id",student.user_id);if(saved.error){status.textContent="Could not change account access: "+saved.error.message;toggle.disabled=false;return;}student.account_status=next;toggle.textContent=next==="suspended"?"Reopen account":"Close account";details.lastChild.lastChild.textContent=next;status.textContent="Student account is now "+next+".";toggle.disabled=false;};
        list.append(card);
      });
      if(!rows.length){const empty=document.createElement("p");empty.textContent="No students match this search.";list.append(empty);}
    }
    search.addEventListener("input",renderRows);renderRows();
  }

  async function buildRseenDownloadBlob(type, data) {
    const canvas=document.createElement("canvas");
    const ctx=canvas.getContext("2d");
    const isFounder=type==="founder_id";
    const isLeaderId=type==="leader_id";
    const isAdminId=type==="admin_id";
    const isId=type==="student_id"||isFounder||isLeaderId||isAdminId;
    canvas.width=isId?1600:1800;canvas.height=isId?1040:1273;
    const W=canvas.width,H=canvas.height;
    const rounded=(x,y,w,h,r,fill,stroke)=>{
      ctx.beginPath();
      if(typeof ctx.roundRect==="function"){ctx.roundRect(x,y,w,h,r);}
      else{
        const rr=Math.min(r,w/2,h/2);
        ctx.moveTo(x+rr,y);ctx.lineTo(x+w-rr,y);ctx.quadraticCurveTo(x+w,y,x+w,y+rr);
        ctx.lineTo(x+w,y+h-rr);ctx.quadraticCurveTo(x+w,y+h,x+w-rr,y+h);
        ctx.lineTo(x+rr,y+h);ctx.quadraticCurveTo(x,y+h,x,y+h-rr);
        ctx.lineTo(x,y+rr);ctx.quadraticCurveTo(x,y,x+rr,y);ctx.closePath();
      }
      if(fill){ctx.fillStyle=fill;ctx.fill();}
      if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=5;ctx.stroke();}
    };
    const text=(value,x,y,size,color="#80572d",weight="600",align="left",font="Georgia, serif")=>{ctx.fillStyle=color;ctx.font=weight+" "+size+"px "+font;ctx.textAlign=align;ctx.textBaseline="alphabetic";ctx.fillText(String(value??""),x,y);};
    const imageFromUrl=async(url)=>{if(!url)return null;try{const controller=new AbortController();const timer=window.setTimeout(()=>controller.abort(),4500);try{const response=await fetch(url,{mode:"cors",cache:"no-store",signal:controller.signal});if(!response.ok)return null;const blob=await response.blob();if(typeof createImageBitmap==="function")return await createImageBitmap(blob);return await new Promise(resolve=>{const image=new Image();const objectUrl=URL.createObjectURL(blob);image.onload=()=>{URL.revokeObjectURL(objectUrl);resolve(image);};image.onerror=()=>{URL.revokeObjectURL(objectUrl);resolve(null);};image.src=objectUrl;});}finally{window.clearTimeout(timer);}}catch(_){return null;}};
    const qrTarget=isFounder?(location.origin+"/verify.html?type=founder&token="+encodeURIComponent(data.verification_token||"")):isLeaderId?(location.origin+"/verify.html?type=leader&token="+encodeURIComponent(data.verification_token||"")):isAdminId?(location.origin+"/verify.html?type=admin&token="+encodeURIComponent(data.verification_token||"")):isId?(location.origin+"/verify.html?type=id&code="+encodeURIComponent(data.identity_verification_token||data.verification_code||"")+"&token="+encodeURIComponent(data.identity_verification_token||"")):(location.origin+"/verify.html?type=certificate&code="+encodeURIComponent(data.verification_code||""));
    const qrUrl="https://api.qrserver.com/v1/create-qr-code/?size="+(isId?"260x260":"180x180")+"&margin=4&data="+encodeURIComponent(qrTarget);
    let qr=await imageFromUrl(qrUrl);
    // Use a second QR provider if the primary image service is temporarily unavailable.
    if(isId&&!qr){
      const fallbackQr="https://quickchart.io/qr?size=260&margin=1&text="+encodeURIComponent(qrTarget);
      qr=await imageFromUrl(fallbackQr);
    }
    const avatar=await imageFromUrl(data.avatar_url);
    if(isFounder){
      // Dedicated premium Founder identity layout; student ID artwork remains unchanged.
      const gold="#e7c66c", pale="#fff4d2", forest="#063b2b", deep="#02271e";
      const bg=ctx.createLinearGradient(0,0,W,H);bg.addColorStop(0,deep);bg.addColorStop(.48,forest);bg.addColorStop(1,"#0b563c");ctx.fillStyle=bg;ctx.fillRect(0,0,W,H);
      rounded(18,18,W-36,H-36,42,null,gold);rounded(38,38,W-76,H-76,30,null,"#a77d2e");
      ctx.save();ctx.globalAlpha=.12;ctx.strokeStyle=gold;ctx.lineWidth=2;for(let x=-H;x<W;x+=46){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x+H,H);ctx.stroke();}ctx.restore();
      ctx.strokeStyle=gold;ctx.lineWidth=5;
      for(const [x,y,sx,sy] of [[62,62,1,1],[W-62,62,-1,1],[62,H-62,1,-1],[W-62,H-62,-1,-1]]){ctx.save();ctx.translate(x,y);ctx.scale(sx,sy);ctx.beginPath();ctx.moveTo(0,112);ctx.bezierCurveTo(8,20,72,0,140,18);ctx.bezierCurveTo(92,62,58,90,0,112);ctx.stroke();for(let n=0;n<3;n++){ctx.beginPath();ctx.ellipse(45+n*25,76-n*23,30,11,-.55,0,Math.PI*2);ctx.stroke();}ctx.restore();}
      const logo=await imageFromUrl("/assets/file_000000009e009210a5c4a2741a91a7b1.png");
      if(logo){ctx.save();ctx.shadowColor="rgba(0,0,0,.35)";ctx.shadowBlur=18;ctx.drawImage(logo,78,72,190,190);ctx.restore();}
      else{text("RSEEN",170,178,62,gold,"900","center","Arial, sans-serif");}
      text("RULCONDER STUDENT EDUCATIONAL",310,112,29,pale,"800","left","Arial, sans-serif");
      text("EXAMINATION NATION",310,151,29,pale,"800","left","Arial, sans-serif");
      text("OFFICIAL FOUNDER IDENTITY",310,211,34,gold,"900","left","Arial, sans-serif");
      text("LEARN  •  EXCEL  •  ACHIEVE",310,250,22,"#d8e9dd","700","left","Arial, sans-serif");
      rounded(1110,78,390,74,22,"#e6c56b",gold);text("FOUNDING AUTHORITY",1305,125,26,deep,"900","center","Arial, sans-serif");
      rounded(82,330,440,520,28,"#f8f1dd",gold);
      if(avatar){ctx.save();ctx.beginPath();ctx.roundRect(96,344,412,492,20);ctx.clip();ctx.drawImage(avatar,96,344,412,492);ctx.restore();}
      else{ctx.fillStyle="#e8dfc9";ctx.fillRect(96,344,412,492);text(String(data.full_name||"F").trim().charAt(0).toUpperCase(),302,640,180,forest,"900","center","Arial, sans-serif");}
      rounded(570,330,940,520,28,"rgba(255,255,255,.07)","#b99243");
      text("THE FOUNDER",630,405,25,gold,"900","left","Arial, sans-serif");
      const founderName=String(data.full_name||"RSEEN FOUNDER");let nameSize=62;ctx.font="900 "+nameSize+"px Arial, sans-serif";while(ctx.measureText(founderName).width>820&&nameSize>34){nameSize-=2;ctx.font="900 "+nameSize+"px Arial, sans-serif";}
      text(founderName,630,485,nameSize,"#ffffff","900","left","Arial, sans-serif");
      ctx.strokeStyle=gold;ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(630,520);ctx.lineTo(1445,520);ctx.stroke();
      text("OFFICIAL TITLE",630,575,19,"#c7ddcf","800","left","Arial, sans-serif");
      text(data.title||"THE FOUNDER & CEO",630,620,34,pale,"900","left","Arial, sans-serif");
      text("ADMINISTRATIVE AUTHORITY",630,690,19,"#c7ddcf","800","left","Arial, sans-serif");
      text("RSEEN SUPER ADMINISTRATOR",630,735,31,gold,"900","left","Arial, sans-serif");
      rounded(630,770,455,48,14,"#0d6848","#b99243");text("●  ACTIVE • VERIFIED IDENTITY",858,802,20,"#ffffff","900","center","Arial, sans-serif");
      if(qr){rounded(1190,580,250,250,22,"#ffffff",gold);ctx.drawImage(qr,1210,600,210,190);text("SCAN TO VERIFY",1315,815,18,forest,"900","center","Arial, sans-serif");}
      text("RSEEN • THE FOUNDER & CEO",W/2,925,29,gold,"900","center","Arial, sans-serif");
      text("Leadership  •  Vision  •  Service  •  Excellence",W/2,965,21,pale,"600","center","Arial, sans-serif");
      text("OFFICIAL DIGITAL IDENTITY  |  VERIFY BEFORE ACCEPTANCE",W/2,1002,15,"#c7ddcf","700","center","Arial, sans-serif");
      const issued=new Date(data.issued_at||Date.now()).toLocaleDateString("en-GB",{day:"numeric",month:"long",year:"numeric"});
      text("ISSUED: "+issued,1490,1020,14,"#c7ddcf","700","right","Arial, sans-serif");
      if(typeof canvas.toBlob==="function"){const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/png"));if(blob)return blob;}
      const dataUrl=canvas.toDataURL("image/png");const parts=dataUrl.split(",");const binary=atob(parts[1]);const bytes=new Uint8Array(binary.length);for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);return new Blob([bytes],{type:"image/png"});
    }
    if(isLeaderId||isAdminId){
      const gold="#e7c66c",pale="#fff4d2",forest="#063b2b",deep="#02271e";
      const bg=ctx.createLinearGradient(0,0,W,H);bg.addColorStop(0,deep);bg.addColorStop(.5,forest);bg.addColorStop(1,"#0b563c");ctx.fillStyle=bg;ctx.fillRect(0,0,W,H);
      rounded(18,18,W-36,H-36,42,null,gold);rounded(38,38,W-76,H-76,30,null,"#a77d2e");
      ctx.save();ctx.globalAlpha=.12;ctx.strokeStyle=gold;ctx.lineWidth=2;for(let x=-H;x<W;x+=46){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x+H,H);ctx.stroke();}ctx.restore();
      const logo=await imageFromUrl("/assets/file_000000009e009210a5c4a2741a91a7b1.png");
      if(logo)ctx.drawImage(logo,78,72,175,175);else text("RSEEN",165,170,58,gold,"900","center","Arial, sans-serif");
      text("RULCONDER STUDENT EDUCATIONAL",300,112,28,pale,"800","left","Arial, sans-serif");
      text("EXAMINATION NATION",300,150,28,pale,"800","left","Arial, sans-serif");
      text(isAdminId?"OFFICIAL ADMINISTRATOR IDENTITY":"OFFICIAL LEADERSHIP IDENTITY",300,210,34,gold,"900","left","Arial, sans-serif");
      text("LEARN  •  EXCEL  •  ACHIEVE",300,250,22,"#d8e9dd","700","left","Arial, sans-serif");
      rounded(1110,78,390,74,22,"#e6c56b",gold);text(isAdminId?"RSEEN ADMINISTRATION":(String(data.profile_category||"leader").toUpperCase()==="EXCOS"?"STUDENT EXCOS":"RSEEN LEADERSHIP"),1305,125,24,deep,"900","center","Arial, sans-serif");
      rounded(82,330,440,520,28,"#f8f1dd",gold);
      if(avatar){ctx.save();ctx.beginPath();ctx.roundRect(96,344,412,492,20);ctx.clip();ctx.drawImage(avatar,96,344,412,492);ctx.restore();}
      else{ctx.fillStyle="#e8dfc9";ctx.fillRect(96,344,412,492);text(String(data.full_name||"L").trim().charAt(0).toUpperCase(),302,640,180,forest,"900","center","Arial, sans-serif");}
      rounded(570,330,940,520,28,"rgba(255,255,255,.07)","#b99243");
      text(isAdminId?"OFFICIAL RSEEN ADMINISTRATOR":"OFFICIAL RSEEN LEADER",630,405,25,gold,"900","left","Arial, sans-serif");
      const leaderName=String(data.full_name||"RSEEN LEADER");let leaderSize=60;ctx.font="900 "+leaderSize+"px Arial, sans-serif";while(ctx.measureText(leaderName).width>820&&leaderSize>32){leaderSize-=2;ctx.font="900 "+leaderSize+"px Arial, sans-serif";}
      text(leaderName,630,485,leaderSize,"#ffffff","900","left","Arial, sans-serif");
      ctx.strokeStyle=gold;ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(630,520);ctx.lineTo(1445,520);ctx.stroke();
      text("OFFICIAL LEADERSHIP POSITION",630,575,19,"#c7ddcf","800","left","Arial, sans-serif");
      text(data.position_title||(isAdminId?"RSEEN ADMINISTRATOR":"RSEEN LEADER"),630,620,34,pale,"900","left","Arial, sans-serif");
      if(isLeaderId&&data.class_level){
        text("CLASS / LEVEL",630,675,18,"#c7ddcf","800","left","Arial, sans-serif");
        text(data.class_level+(data.department?"  •  "+String(data.department).toUpperCase():""),630,712,25,pale,"900","left","Arial, sans-serif");
      }
      text("RSEEN AUTHORITY",630,755,18,"#c7ddcf","800","left","Arial, sans-serif");
      text(isAdminId?"RSEEN ADMINISTRATIVE TEAM":(data.profile_category==="excos"?"STUDENT EXECUTIVE COUNCIL":"OFFICIAL LEADERSHIP TEAM"),630,790,22,gold,"900","left","Arial, sans-serif");
      rounded(630,810,455,42,14,"#0d6848","#b99243");text("●  ACTIVE • VERIFIED IDENTITY",858,838,18,"#ffffff","900","center","Arial, sans-serif");
      if(qr){rounded(1190,580,250,250,22,"#ffffff",gold);ctx.drawImage(qr,1210,600,210,190);text("SCAN TO VERIFY",1315,815,18,forest,"900","center","Arial, sans-serif");}
      text(isAdminId?"RSEEN • ADMINISTRATION IN SERVICE":"RSEEN • LEADERSHIP IN SERVICE",W/2,925,29,gold,"900","center","Arial, sans-serif");
      text(isAdminId?"Administration  •  Integrity  •  Service  •  Excellence":"Leadership  •  Education  •  Responsibility  •  Excellence",W/2,965,20,pale,"600","center","Arial, sans-serif");
      text("OFFICIAL DIGITAL IDENTITY  |  VERIFY BEFORE ACCEPTANCE",W/2,1002,15,"#c7ddcf","700","center","Arial, sans-serif");
      const issued=new Date(data.issued_at||Date.now()).toLocaleDateString("en-GB",{day:"numeric",month:"long",year:"numeric"});
      text("ISSUED: "+issued,1490,1020,14,"#c7ddcf","700","right","Arial, sans-serif");
      if(typeof canvas.toBlob==="function"){const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/png"));if(blob)return blob;}
      const dataUrl=canvas.toDataURL("image/png");const parts=dataUrl.split(",");const binary=atob(parts[1]);const bytes=new Uint8Array(binary.length);for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);return new Blob([bytes],{type:"image/png"});
    }
    if(isId){
      const band=String(data.rating_band||"").toLowerCase();
      let category=isFounder?"Founder":"Bronze",accent=isFounder?"#c69a24":"#a85b2b",accent2=isFounder?"#ffe58a":"#f1c18a",dark=isFounder?"#5a4100":"#65351e",seal=isFounder?"#e0bd43":"#b96a35",ribbon=isFounder?"#075b39":"#8b3d22";
      if(band.includes("pro gold")||band.includes("super gold")){category="Pro Gold";accent="#c69a24";accent2="#ffe58a";dark="#073e2a";seal="#e0bd43";ribbon="#075b39";}
      else if(band.includes("mini gold")||band==="gold"||band.includes(" gold")){category="Gold";accent="#c18b12";accent2="#ffe17a";dark="#765000";seal="#e4b72a";ribbon="#9b6a08";}
      else if(band.includes("mini silver")||band.includes("super silver")||band.includes("silver")){category="Silver";accent="#8b949e";accent2="#e5e9ed";dark="#39434d";seal="#c3cbd2";ribbon="#56616b";}
      else if(band.includes("bronze")){category="Bronze";}
      const isPro=false; // Student cards use a clean white-and-green design. Admin/leadership cards retain their own design.
      accent="#075b39";accent2="#b8d8c5";dark="#075b39";seal="#075b39";ribbon="#075b39";
      const bg=ctx.createLinearGradient(0,0,W,H);
      if(isPro){bg.addColorStop(0,"#063d2a");bg.addColorStop(.55,"#075b39");bg.addColorStop(1,"#022d20");}
      else{bg.addColorStop(0,"#ffffff");bg.addColorStop(.55,"#ffffff");bg.addColorStop(1,"#f7fbf8");}
      ctx.fillStyle=bg;ctx.fillRect(0,0,W,H);
      rounded(18,18,W-36,H-36,42,isPro?"#06432e":"#fffaf0",accent);
      rounded(34,34,W-68,H-68,34,null,accent2);
      // Ornate metallic frame and corner flourishes.
      ctx.strokeStyle=accent2;ctx.lineWidth=5;
      for(const [x,y,sx,sy] of [[55,55,1,1],[W-55,55,-1,1],[55,H-55,1,-1],[W-55,H-55,-1,-1]]){
        ctx.save();ctx.translate(x,y);ctx.scale(sx,sy);ctx.beginPath();ctx.moveTo(0,105);ctx.bezierCurveTo(8,20,70,0,135,18);ctx.bezierCurveTo(90,58,55,88,0,105);ctx.stroke();
        for(let n=0;n<3;n++){ctx.beginPath();ctx.ellipse(45+n*24,70-n*22,30,11,-.55,0,Math.PI*2);ctx.stroke();}ctx.restore();
      }
      const logo=await imageFromUrl("/assets/file_000000009e009210a5c4a2741a91a7b1.png");
      if(logo){ctx.drawImage(logo,72,65,175,175);}
      else{text("RSEEN",160,155,56,isPro?"#ffe17a":"#075b39","900","center","Arial, sans-serif");}
      text("RSEEN",310,112,82,isPro?"#ffe17a":"#075b39","900","left","Arial, sans-serif");
      text("RULCONDER STUDENT EDUCATIONAL",315,158,27,isPro?"#ffffff":"#171717","800","left","Arial, sans-serif");
      text("EXAMINATION NATION",315,194,27,isPro?"#ffffff":"#171717","800","left","Arial, sans-serif");
      text("Learn  •  Excel  •  Achieve",315,232,25,isPro?"#f5d879":"#075b39","italic 700","left");
      rounded(300,252,780,70,24,"#075b39",accent2);
      text(isFounder?"FOUNDER ID CARD":"STUDENT ID CARD",690,300,42,"#ffffff","900","center","Arial, sans-serif");
      // Category medallion.
      ctx.save();ctx.translate(1370,190);ctx.fillStyle=dark;ctx.strokeStyle=accent2;ctx.lineWidth=10;ctx.beginPath();ctx.arc(0,0,112,0,Math.PI*2);ctx.fill();ctx.stroke();
      ctx.strokeStyle=accent;ctx.lineWidth=5;ctx.beginPath();ctx.arc(0,0,91,0,Math.PI*2);ctx.stroke();
      text("★",0,-46,35,accent2,"900","center","Arial, sans-serif");
      text(category.toUpperCase(),0,10,category==="PRO GOLD"?27:32,accent2,"900","center","Arial, sans-serif");
      text(isFounder?"OFFICIAL": "CATEGORY",0,48,20,isPro?"#ffffff":"#fffaf0","800","center","Arial, sans-serif");
      text("★  ★  ★",0,80,22,accent2,"800","center","Arial, sans-serif");ctx.restore();
      // Student photograph.
      rounded(72,365,390,500,24,isPro?"#f7f0dc":"#ffffff",accent);
      if(avatar){ctx.save();ctx.beginPath();ctx.roundRect(84,377,366,476,18);ctx.clip();ctx.drawImage(avatar,84,377,366,476);ctx.restore();}
      else{text(String(data.full_name||"S").trim().charAt(0).toUpperCase(),267,650,150,isPro?"#075b39":"#236045","900","center","Arial, sans-serif");}
      // Student details.
      const ink=isPro?"#ffffff":"#171717",muted=isPro?"#d4e8dc":"#5b625e";
      const fit=(value,max,size)=>{let z=size;ctx.font="800 "+z+"px Arial, sans-serif";while(ctx.measureText(String(value||"—")).width>max&&z>24){z-=2;ctx.font="800 "+z+"px Arial, sans-serif";}return z;};
      const field=(label,value,x,y,max=600)=>{text(label,x,y,22,muted,"800","left","Arial, sans-serif");text(value||"—",x,y+43,34,ink,"800","left","Arial, sans-serif");};
      text(String(data.full_name||"RSEEN STUDENT"),520,405,fit(data.full_name||"RSEEN STUDENT",650,48),ink,"900","left","Arial, sans-serif");
      ctx.strokeStyle=accent2;ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(520,435);ctx.lineTo(1170,435);ctx.stroke();
      if(isFounder){
        field("OFFICIAL ROLE",data.title||"THE FOUNDER & CEO",520,495,650);
        field("OFFICIAL EMAIL",data.email,520,605,650);
        field("IDENTITY STATUS","VERIFIED SUPER ADMINISTRATOR",520,715,650);
      }else{
        field("STUDENT ID",data.student_code,520,495,650);
        field("CLASS",data.class_level,520,605,300);
        field("COUNTRY",data.country_of_study||data.nationality||"—",850,605,320);
        field("SESSION",data.session_title||"Current Session",520,715,650);
        if(data.is_leader){rounded(520,735,640,48,14,isPro?"#0b6843":"#f7e7b2",accent2);text("RSEEN EXCOS • "+String(data.leadership_position||"STUDENT LEADER").toUpperCase(),540,768,23,isPro?"#ffe17a":"#674600","900","left","Arial, sans-serif");}
      }
      if(!isFounder){
        // Show the student's latest officially finalized overall score; never invent a score.
        rounded(520,790,640,105,20,isPro?"#0b6843":"#fffdf6",accent2);
        text("LATEST APPROVED SCORE",550,825,21,isPro?"#f5d879":dark,"900","left","Arial, sans-serif");
        const scoreLabel=data.result_finalized&&data.score_percent!==null&&data.score_percent!==undefined
          ?Number(data.score_percent).toFixed(2)+"%":"PENDING";
        text(scoreLabel,550,875,43,ink,"900","left","Arial, sans-serif");
        if(data.result_finalized&&data.rating_band)text(String(data.rating_band).toUpperCase(),1120,865,20,isPro?"#f5d879":dark,"800","right","Arial, sans-serif");
      }
      // Dashboard QR (authentication is still required when the student scans).
      if(qr){rounded(1230,555,285,300,24,"#ffffff",accent);ctx.drawImage(qr,1255,580,235,205);text("SCAN TO VERIFY",1372,815,23,"#075b39","900","center","Arial, sans-serif");text("official identity",1372,842,21,"#075b39","800","center","Arial, sans-serif");}
      text(isFounder?"THE FOUNDER • THE VISION • THE NATION":"A Leader in African Education",W/2,930,31,isPro?"#ffe17a":"#493a2c","italic 700","center");
      ctx.strokeStyle=accent2;ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(100,950);ctx.lineTo(520,950);ctx.moveTo(1080,950);ctx.lineTo(1500,950);ctx.stroke();
      text(isFounder?"THE FOUNDER & CEO":"DIRECTOR GENERAL",W/2,980,17,isPro?"#ffffff":"#333333","800","center","Arial, sans-serif");
    }else{
      // Four official RSEEN certificate families. The original crest is loaded from the
      // same asset used by the live site's favicon and header; never redraw or substitute it.
      const band=String(data.rating_band||"").toLowerCase();
      const score=Number(data.score_percent??0);
      let category="Bronze", accent="#9b5428", accent2="#e0a15a", dark="#65351e", medal="#b96a35", ribbon="#8b3d22";
      if(band.includes("pro gold")||band.includes("super gold")||score>=90){category="Pro Gold";accent="#b88916";accent2="#f7df79";dark="#594000";medal="#d8ad24";ribbon="#075b39";}
      else if(band.includes("gold")||band.includes("mini gold")||score>=80){category="Gold";accent="#bd8a12";accent2="#f5d66d";dark="#694900";medal="#e0b51d";ribbon="#9b6a08";}
      else if(band.includes("silver")||score>=50){category="Silver";accent="#7c8791";accent2="#dce2e7";dark="#34414c";medal="#aeb8c0";ribbon="#56616b";}
      const paper=ctx.createLinearGradient(0,0,W,H);paper.addColorStop(0,"#fffef6");paper.addColorStop(.5,"#f8f1dc");paper.addColorStop(1,"#fff9e9");
      ctx.fillStyle=paper;ctx.fillRect(0,0,W,H);
      const frame=(inset,width,color)=>{ctx.strokeStyle=color;ctx.lineWidth=width;ctx.strokeRect(inset,inset,W-inset*2,H-inset*2);};
      frame(18,13,accent);frame(35,4,accent2);frame(49,2,"#d8c49b");
      // Corner ornaments and side laurels.
      ctx.strokeStyle=accent2;ctx.lineWidth=4;
      for(const [x,y,sx,sy] of [[65,65,1,1],[W-65,65,-1,1],[65,H-65,1,-1],[W-65,H-65,-1,-1]]){
        ctx.save();ctx.translate(x,y);ctx.scale(sx,sy);
        ctx.beginPath();ctx.moveTo(0,85);ctx.bezierCurveTo(5,8,65,0,112,12);ctx.bezierCurveTo(72,42,55,65,0,85);ctx.stroke();
        ctx.beginPath();ctx.ellipse(48,34,28,12,-.55,0,Math.PI*2);ctx.stroke();
        ctx.beginPath();ctx.ellipse(75,12,25,10,-.25,0,Math.PI*2);ctx.stroke();ctx.restore();
      }
      const drawLaurel=(x,flip)=>{ctx.save();ctx.translate(x,0);ctx.scale(flip,1);ctx.strokeStyle=accent2;ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(0,420);ctx.bezierCurveTo(95,530,95,760,0,875);ctx.stroke();for(let k=0;k<8;k++){const y=470+k*48;ctx.beginPath();ctx.ellipse(28,y,35,13,-.65,0,Math.PI*2);ctx.stroke();}ctx.restore();};
      drawLaurel(75,1);drawLaurel(W-75,-1);
      // Official RSEEN logo from the exact live-site asset path.
      const logo=await imageFromUrl("/assets/file_000000009e009210a5c4a2741a91a7b1.png");
      if(logo){const lw=190,lh=190;ctx.drawImage(logo,(W-lw)/2,55,lw,lh);}
      text("RULCONDER STUDENT",W/2,275,25,"#075b39","900","center","Arial, sans-serif");
      text("EDUCATIONAL EXAMINATION NATION",W/2,310,25,"#075b39","900","center","Arial, sans-serif");
      text("(RSEEN)",W/2,342,20,"#075b39","800","center","Arial, sans-serif");
      text("Excellence, Knowledge and a Greater Tomorrow",W/2,377,20,"#174b32","italic 600","center");
      // Category ribbon.
      ctx.fillStyle=dark;ctx.beginPath();ctx.moveTo(210,415);ctx.lineTo(W-210,415);ctx.lineTo(W-245,510);ctx.lineTo(245,510);ctx.closePath();ctx.fill();
      ctx.strokeStyle=accent2;ctx.lineWidth=8;ctx.stroke();
      text("★",255,482,34,accent2,"700","center");text("★",W-255,482,34,accent2,"700","center");
      text(category.toUpperCase()+" CERTIFICATE",W/2,480,52,"#fffdf5","900","center");
      text("This is to certify that",W/2,575,30,"#1d2b20","700","center");
      const name=String(data.full_name||"RSEEN Student");let nameSize=78;ctx.font="italic 700 "+nameSize+"px Georgia, serif";while(ctx.measureText(name).width>W-360&&nameSize>38){nameSize-=2;ctx.font="italic 700 "+nameSize+"px Georgia, serif";}
      text(name,W/2,690,nameSize,"#075b39","italic 700","center");
      ctx.strokeStyle=accent2;ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(260,720);ctx.lineTo(W-260,720);ctx.stroke();
      // Prominent score panel: the exact approved monthly score is the visual focus.
      const scoreCardX=W/2-310,scoreCardY=755,scoreCardW=620,scoreCardH=178;
      const scoreFill=ctx.createLinearGradient(scoreCardX,scoreCardY,scoreCardX+scoreCardW,scoreCardY+scoreCardH);
      scoreFill.addColorStop(0,"#ffffff");scoreFill.addColorStop(1,"#f4f8f1");
      rounded(scoreCardX,scoreCardY,scoreCardW,scoreCardH,26,scoreFill,accent2);
      text("OFFICIAL MONTHLY ASSESSMENT SCORE",W/2,795,19,dark,"800","center","Arial, sans-serif");
      text(score.toFixed(2)+"%",W/2,882,82,"#075b39","900","center","Arial, sans-serif");
      text("Performance Rating: "+(data.rating_band||category),W/2,974,27,dark,"800","center","Arial, sans-serif");
      if(data.is_leader)text("RSEEN EXCOS • "+String(data.leadership_position||"STUDENT LEADER").toUpperCase(),W/2,742,25,dark,"900","center","Arial, sans-serif");
      const wishes={Bronze:"Keep striving for greater heights!",Silver:"Keep pushing for excellence!",Gold:"You are a shining star!","Pro Gold":"An Academic Champion!"};
      text(wishes[category],W/2,1020,30,"#075b39","italic 700","center");
      // Gold/metallic medallion and award tails.
      ctx.fillStyle=ribbon;ctx.beginPath();ctx.moveTo(W/2-70,1090);ctx.lineTo(W/2-35,1215);ctx.lineTo(W/2,1180);ctx.lineTo(W/2+35,1215);ctx.lineTo(W/2+70,1090);ctx.closePath();ctx.fill();
      ctx.fillStyle=medal;ctx.beginPath();ctx.arc(W/2,1055,91,0,Math.PI*2);ctx.fill();ctx.strokeStyle=accent2;ctx.lineWidth=8;ctx.stroke();
      ctx.beginPath();ctx.arc(W/2,1055,72,0,Math.PI*2);ctx.strokeStyle="#fff3c4";ctx.lineWidth=3;ctx.stroke();
      text("RSEEN",W/2,1048,25,dark,"900","center","Arial, sans-serif");text("HONOUR",W/2,1080,17,dark,"800","center","Arial, sans-serif");
      // Issue details, director sign-off and QR verification.
      const issued=new Date(data.issued_at||Date.now()).toLocaleDateString("en-GB",{day:"numeric",month:"long",year:"numeric"});
      const session=data.session_title||data.session_name||"Monthly Session";
      text("▦  Issue Date: "+issued,90,1190,19,"#222","700","left","Arial, sans-serif");
      text("♟  Class: "+(data.class_level||"—"),90,1225,19,"#222","700","left","Arial, sans-serif");
      text("▣  Session: "+session,90,1260,19,"#222","700","left","Arial, sans-serif");
      ctx.strokeStyle="#222";ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(W-520,1165);ctx.lineTo(W-285,1165);ctx.stroke();
      text("RSEEN Director",W-400,1198,20,"#111","800","center","Arial, sans-serif");
      text("Certificate ID: "+(data.certificate_number||data.verification_code||"RSEEN"),W-400,1230,16,dark,"700","center","Arial, sans-serif");
      if(qr){ctx.fillStyle="#fff";ctx.fillRect(W-205,H-205,132,132);ctx.drawImage(qr,W-199,H-199,120,120);}
      text("VERIFY HERE",W-139,H-55,14,dark,"800","center","Arial, sans-serif");
      if(data.is_leader)text("RSEEN EXCOS • "+String(data.leadership_position||"STUDENT LEADER").toUpperCase(),W/2,735,21,dark,"900","center","Arial, sans-serif");
      text("LEARN  •  EXCEL  •  ACHIEVE",W/2,H-32,18,"#075b39","800","center","Arial, sans-serif");
    }
    if(typeof canvas.toBlob==="function"){
      const blob=await new Promise((resolve)=>canvas.toBlob(resolve,"image/png"));
      if(blob)return blob;
    }
    if(typeof canvas.toDataURL==="function"){
      const dataUrl=canvas.toDataURL("image/png");
      const parts=dataUrl.split(",");
      if(parts.length===2){
        const binary=atob(parts[1]);const bytes=new Uint8Array(binary.length);
        for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
        return new Blob([bytes],{type:"image/png"});
      }
    }
    throw new Error("This browser could not export the certificate image. Please open RSEEN in Chrome and try again.");
  }

  async function downloadRseenDocument(type, data, button, status) {
    button.disabled=true;
    const original=button.textContent;button.textContent="Preparing download…";
    try{
      const blob=await buildRseenDownloadBlob(type,data);
      const url=URL.createObjectURL(blob);const link=document.createElement("a");
      const base=type==="founder_id"?"RSEEN-Founder-ID":type==="student_id"?"RSEEN-Student-ID":"RSEEN-Academic-Certificate";
      link.href=url;link.download=base+"-"+String(data.student_code||"Student").replace(/[^a-z0-9_-]/gi,"-")+".png";
      link.style.position="fixed";link.style.left="-10000px";link.style.top="0";
      document.body.appendChild(link);
      try{link.click();}finally{link.remove();}
      window.setTimeout(()=>URL.revokeObjectURL(url),120000);
      status.textContent="Your "+(type==="student_id"?"Student ID card":"certificate")+" is ready. If your phone does not start the download automatically, open the image from your browser downloads.";
      if(data.downloads_remaining!==undefined)status.textContent+=" "+data.downloads_remaining+" successful download(s) remain for this monthly session.";
    }catch(error){status.textContent=error.message||"The download could not be prepared. Please try again.";}
    finally{button.disabled=false;button.textContent=original;}
  }

  async function renderAdminCertificatesPanel(){
    panelContent.innerHTML="<p>Loading certificate management…</p>";
    const [students,sessions,certs]=await Promise.all([
      supabaseClient.rpc("admin_list_rseen_students"),
      supabaseClient.from("monthly_sessions").select("id,title").order("starts_on",{ascending:false}).limit(50),
      supabaseClient.from("certificates").select("id,student_id,session_id,certificate_number,score_percent,issued_at,revoked_at").order("issued_at",{ascending:false}).limit(200)
    ]);
    if(students.error||sessions.error||certs.error){renderMessage("Certificate panel could not load: "+(students.error||sessions.error||certs.error).message);return;}
    panelContent.innerHTML="";
    const heading=document.createElement("h3");heading.textContent="Official certificate issuance";
    const intro=document.createElement("p");intro.textContent="Certificates can only be issued from an officially finalised monthly result. The student’s approved score, grade and position are taken directly from the result record; administrators cannot type or override them here.";
    panelContent.append(heading,intro);
    const form=document.createElement("form");form.className="auth-form admin-record-card";
    const studentSelect=document.createElement("select");studentSelect.required=true;
    const first=document.createElement("option");first.value="";first.textContent="Select student";studentSelect.append(first);
    (students.data||[]).forEach(st=>{const o=document.createElement("option");o.value=st.user_id;o.textContent=(st.full_name||"Student")+" · "+(st.student_code||st.email||st.user_id)+" · "+st.class_level;studentSelect.append(o);});
    const sessionSelect=document.createElement("select");sessionSelect.required=true;
    const sessionFirst=document.createElement("option");sessionFirst.value="";sessionFirst.textContent="Select monthly session";sessionSelect.append(sessionFirst);
    (sessions.data||[]).forEach(x=>{const o=document.createElement("option");o.value=x.id;o.textContent=x.title;sessionSelect.append(o);});
    const eligibility=document.createElement("div");eligibility.className="admin-record-card";eligibility.textContent="Select a student and monthly session to check the official result.";
    const publish=document.createElement("button");publish.type="submit";publish.className="btn btn-primary";publish.textContent="Issue Certificate";publish.disabled=true;
    const status=document.createElement("p");status.setAttribute("role","status");
    [["Student",studentSelect],["Monthly session",sessionSelect]].forEach(([label,control])=>{const wrap=document.createElement("div");wrap.className="form-field";const l=document.createElement("label");l.textContent=label;wrap.append(l,control);form.append(wrap);});
    form.append(eligibility,publish,status);panelContent.append(form);
    let approved=null;
    const checkEligibility=async()=>{
      approved=null;publish.disabled=true;eligibility.textContent="Checking official result…";
      if(!studentSelect.value||!sessionSelect.value){eligibility.textContent="Select a student and monthly session.";return;}
      const result=await supabaseClient.from("student_results").select("overall_percent,rating_band,position,finalized").eq("student_id",studentSelect.value).eq("session_id",sessionSelect.value).eq("finalized",true).maybeSingle();
      if(result.error){eligibility.textContent="Could not verify eligibility: "+result.error.message;return;}
      if(!result.data){eligibility.textContent="Not eligible yet: the student's result has not been finalised.";return;}
      approved=result.data;
      eligibility.textContent="Official final score: "+Number(approved.overall_percent).toFixed(2)+"% · Grade: "+(approved.rating_band||"Not assigned")+" · Overall position: "+(approved.position||"Pending")+". Ready to issue.";
      publish.disabled=false;
    };
    studentSelect.addEventListener("change",checkEligibility);sessionSelect.addEventListener("change",checkEligibility);
    form.onsubmit=async e=>{
      e.preventDefault();if(!approved||publish.disabled)return;
      publish.disabled=true;status.textContent="Issuing verified certificate…";
      const current=await supabaseClient.from("student_results").select("overall_percent,rating_band,finalized").eq("student_id",studentSelect.value).eq("session_id",sessionSelect.value).eq("finalized",true).maybeSingle();
      if(current.error||!current.data){status.textContent="The approved result changed or is no longer eligible. Please check again.";await checkEligibility();return;}
      const saved=await supabaseClient.rpc("admin_generate_rseen_certificate",{p_student_id:studentSelect.value,p_session_id:sessionSelect.value});
      if(saved.error){status.textContent="Certificate could not be issued: "+saved.error.message;await checkEligibility();return;}
      status.textContent="Certificate issued using the official finalised score. Preparing the certificate download…";
      const student=students.data.find(x=>x.user_id===studentSelect.value)||{};
      const leader=await supabaseClient.from("leadership_profiles").select("position_title,appointed_on").eq("student_user_id",studentSelect.value).eq("profile_category","excos").eq("is_published",true).order("appointed_on",{ascending:false}).limit(1).maybeSingle();
      if(leader.error)throw leader.error;
      const certificateData={...saved.data,student_code:student.student_code||saved.data.student_code,department:student.department||saved.data.department,school_name:student.school_name||saved.data.school_name,is_leader:!!leader.data,leadership_position:leader.data?.position_title||null,appointed_on:leader.data?.appointed_on||null};
      await downloadRseenDocument("certificate",certificateData,publish,status);
      await renderAdminCertificatesPanel();
    };
    const listTitle=document.createElement("h3");listTitle.textContent="Issued certificates";panelContent.append(listTitle);
    const names=new Map((students.data||[]).map(x=>[x.user_id,x]));
    (certs.data||[]).forEach(c=>{
      const card=document.createElement("article");card.className="admin-record-card";
      const st=names.get(c.student_id)||{};const h=document.createElement("strong");h.textContent=(st.full_name||"Student")+" · "+(c.certificate_number||"Certificate");
      const meta=document.createElement("p");meta.textContent=(st.class_level||"")+" · "+Number(c.score_percent).toFixed(2)+"% · "+(c.revoked_at?"Revoked":"Valid");
      const action=document.createElement("button");action.type="button";action.className="btn btn-secondary";action.textContent=c.revoked_at?"Restore certificate":"Revoke certificate";
      action.onclick=async()=>{if(!window.confirm((c.revoked_at?"Restore":"Revoke")+" this certificate?"))return;action.disabled=true;const saved=await supabaseClient.from("certificates").update({revoked_at:c.revoked_at?null:new Date().toISOString()}).eq("id",c.id);if(saved.error){status.textContent="Could not update certificate: "+saved.error.message;action.disabled=false;}else await renderAdminCertificatesPanel();};
      card.append(h,meta,action);panelContent.append(card);
    });
  }

  async function renderStudentCertificatesPanel(){
    const auth=await supabaseClient.auth.getSession(),user=auth.data.session?.user;
    if(!user)return renderAuthPanel("student");
    const [certs,profile,student,activeSession,leadership]=await Promise.all([
      supabaseClient.from("certificates").select("id,session_id,certificate_number,verification_code,score_percent,issued_at,revoked_at").eq("student_id",user.id).order("issued_at",{ascending:false}),
      supabaseClient.from("profiles").select("full_name,avatar_url").eq("id",user.id).maybeSingle(),
      supabaseClient.from("student_profiles").select("student_code,class_level,department,school_name,identity_verification_token").eq("user_id",user.id).maybeSingle(),
      supabaseClient.from("monthly_sessions").select("id,title").eq("status","active").order("starts_on",{ascending:false}).limit(1).maybeSingle(),
      supabaseClient.from("leadership_profiles").select("position_title,appointed_on").eq("student_user_id",user.id).eq("profile_category","excos").eq("is_published",true).order("appointed_on",{ascending:false}).limit(1).maybeSingle()
    ]);
    if(certs.error||profile.error||student.error||activeSession.error||leadership.error){renderMessage("Your certificate centre could not load: "+(certs.error||profile.error||student.error||activeSession.error||leadership.error).message);return;}
    let certSession=activeSession.data;
    if(!certSession){const latest=await supabaseClient.from("monthly_sessions").select("id,title").order("starts_on",{ascending:false}).limit(1).maybeSingle();if(latest.error){renderMessage("Your monthly session could not load: "+latest.error.message);return;}certSession=latest.data;}
    panelContent.innerHTML="";
    const heading=document.createElement("h3");heading.textContent="RSEEN Certificate Generator";
    const intro=document.createElement("p");intro.textContent="Generate your monthly RSEEN certificate once your result is finalised. There is no minimum score requirement: any finalised score, including a low score or 0%, can receive a certificate. Your actual score will be displayed accurately.";
    panelContent.append(heading,intro);
    const resultBox=document.createElement("section");resultBox.className="admin-record-card";
    const resultTitle=document.createElement("h4");resultTitle.textContent="Your latest approved result";
    const resultText=document.createElement("p");resultText.textContent="Checking your result…";
    const generate=document.createElement("button");generate.type="button";generate.className="btn btn-primary";generate.textContent="Generate & Download Certificate";
    const status=document.createElement("p");status.setAttribute("role","status");status.setAttribute("aria-live","polite");
    resultBox.append(resultTitle,resultText,generate,status);panelContent.append(resultBox);
    let approvedResult=null;
    if(certSession){
      const rr=await supabaseClient.from("student_results").select("overall_percent,rating_band,position,level_position,finalized,finalized_at").eq("student_id",user.id).eq("session_id",certSession.id).eq("finalized",true).maybeSingle();
      if(rr.error){resultText.textContent="Your approved result could not be checked: "+rr.error.message;generate.disabled=true;}
      else{
        approvedResult=rr.data;
        if(approvedResult){
          resultText.textContent="Final score: "+Number(approvedResult.overall_percent).toFixed(2)+"% · Grade: "+(approvedResult.rating_band||"Pending")+".";
          
        }else{resultText.textContent="Your result for "+certSession.title+" has not been finalised yet. Certificate generation will unlock after official approval.";generate.disabled=true;}
      }
    }else{resultText.textContent="There is no active monthly session at the moment.";generate.disabled=true;}
    generate.addEventListener("click",async()=>{
      if(generate.disabled||!approvedResult)return;
      generate.disabled=true;const originalLabel=generate.textContent;generate.textContent="Generating certificate…";
      status.textContent="Checking your approved result and preparing your certificate…";
      try{
        const issued=await supabaseClient.rpc("generate_rseen_student_document",{p_document_type:"certificate"});
        if(issued.error)throw new Error(issued.error.message||"The certificate could not be issued.");
        const payload=Array.isArray(issued.data)?issued.data[0]:issued.data;
        if(!payload||payload.document_type!=="certificate"||!payload.verification_code||!payload.certificate_number)throw new Error("RSEEN did not return a complete certificate record. Please refresh and try again.");
        const certificateData={...payload,full_name:profile.data?.full_name||payload.full_name,avatar_url:profile.data?.avatar_url||payload.avatar_url,student_code:student.data?.student_code||payload.student_code,class_level:student.data?.class_level||payload.class_level,department:student.data?.department||payload.department,school_name:student.data?.school_name||payload.school_name,session_title:certSession?.title||payload.session_title,score_percent:approvedResult.overall_percent,rating_band:approvedResult.rating_band||payload.rating_band,is_leader:!!leadership.data,leadership_position:leadership.data?.position_title||null,appointed_on:leadership.data?.appointed_on||null,issued_at:payload.issued_at||new Date().toISOString()};
        await downloadRseenDocument("certificate",certificateData,generate,status);
        if(status.textContent.includes("ready"))await renderStudentCertificatesPanel();
      }catch(error){status.textContent=error.message||"Certificate generation failed. Please try again.";generate.disabled=false;generate.textContent=originalLabel;}
    });
    const listTitle=document.createElement("h3");listTitle.textContent="My issued certificates";panelContent.append(listTitle);
    if(!(certs.data||[]).length){const empty=document.createElement("p");empty.textContent="You have no issued certificates yet.";panelContent.append(empty);}
    for(const c of certs.data||[]){
      const card=document.createElement("article");card.className="admin-record-card";
      const h=document.createElement("h4");h.textContent=c.certificate_number;
      const meta=document.createElement("p");meta.textContent="Final score: "+Number(c.score_percent).toFixed(2)+"% · Issued: "+new Date(c.issued_at).toLocaleDateString("en-NG")+" · "+(c.revoked_at?"Revoked":"Valid");
      card.append(h,meta);
      if(c.revoked_at){const revoked=document.createElement("p");revoked.textContent="This certificate has been revoked. It cannot be used as proof of achievement.";card.append(revoked);}
      else{
        const download=document.createElement("button");download.type="button";download.className="btn btn-secondary";download.textContent="Download Certificate PNG";
        download.addEventListener("click",async()=>{
          const [sessionResult,resultResult]=await Promise.all([
            supabaseClient.from("monthly_sessions").select("title").eq("id",c.session_id).maybeSingle(),
            supabaseClient.from("student_results").select("rating_band,position,level_position").eq("student_id",user.id).eq("session_id",c.session_id).eq("finalized",true).maybeSingle()
          ]);
          const data={
            full_name:profile.data?.full_name||"RSEEN Student",avatar_url:profile.data?.avatar_url,
            student_code:student.data?.student_code,class_level:student.data?.class_level,
            department:student.data?.department,school_name:student.data?.school_name,
            session_title:sessionResult.data?.title||"RSEEN Monthly Session",
            score_percent:c.score_percent,rating_band:resultResult.data?.rating_band||"Achievement",
            position:resultResult.data?.position,certificate_number:c.certificate_number,
            verification_code:c.verification_code,is_leader:!!leadership.data,leadership_position:leadership.data?.position_title||null,appointed_on:leadership.data?.appointed_on||null,issued_at:c.issued_at
          };
          await downloadRseenDocument("certificate",data,download,status);
        });
        card.append(download);
      }
      panelContent.append(card);
    }
  }

  async function renderAdminSystemSettings(){
    panelContent.innerHTML="<p>Loading application settings…</p>";
    const result=await supabaseClient.from("system_settings").select("setting_key,setting_value,description,updated_at").order("setting_key");
    if(result.error){renderMessage("Unable to load application settings: "+result.error.message);return;}
    const rows=new Map((result.data||[]).map(x=>[x.setting_key,x]));
    const groups=[
      {id:"platform",title:"Platform availability",eyebrow:"CORE APPLICATION",description:"Control whether RSEEN and the student workspace can be accessed.",items:[
        ["maintenance_mode","Maintenance mode",false,"Temporarily close student access while administrators continue working."],
        ["student_portal_enabled","Student portal",true,"Allow students to sign in and use their personal workspace."]
      ]},
      {id:"access",title:"Registration & access",eyebrow:"ACCOUNT MANAGEMENT",description:"Manage new student onboarding and account entry.",items:[
        ["registration_enabled","New registrations",true,"Allow new students to create RSEEN accounts."]
      ]},
      {id:"finance",title:"Payments",eyebrow:"FINANCIAL OPERATIONS",description:"Manage the monthly payment submission process.",items:[
        ["payments_enabled","Payment submissions",true,"Allow students to submit monthly payment receipts for administrator review."]
      ]},
      {id:"learning",title:"Learning & assessment",eyebrow:"ACADEMIC ENGINE",description:"Control access to the core learning and assessment tools.",items:[
        ["assessments_enabled","Assignments, tests & examinations",true,"Allow students to open and submit their monthly assessments."]
      ]},
      {id:"communication",title:"Certificates & communication",eyebrow:"STUDENT EXPERIENCE",description:"Manage student-facing recognition and announcements.",items:[
        ["certificates_enabled","Certificates",true,"Allow students to view certificates published to their accounts."],
        ["announcements_enabled","Announcements",true,"Show administrator announcements and student notifications."]
      ]}
    ];
    panelContent.innerHTML="";
    const shell=document.createElement("div");shell.className="rseen-settings-workspace";
    const hero=document.createElement("section");hero.className="rseen-settings-hero";
    const heroCopy=document.createElement("div");
    const eyebrow=document.createElement("span");eyebrow.className="rseen-settings-eyebrow";eyebrow.textContent="APPLICATION CONTROL CENTRE";
    const title=document.createElement("h2");title.textContent="RSEEN Settings";
    const desc=document.createElement("p");desc.textContent="Configure the services that power the student experience. Each section saves independently, so you can manage the application without changing unrelated settings.";
    heroCopy.append(eyebrow,title,desc);
    const summary=document.createElement("div");summary.className="rseen-settings-summary";
    const activeCount=groups.flatMap(g=>g.items).filter(([key,,fallback])=>(rows.has(key)?rows.get(key).setting_value===true:fallback)).length;
    const totalCount=groups.reduce((n,g)=>n+g.items.length,0);
    const summaryValue=document.createElement("strong");summaryValue.textContent=activeCount+" / "+totalCount;
    const summaryLabel=document.createElement("span");summaryLabel.textContent="services enabled";
    summary.append(summaryValue,summaryLabel);hero.append(heroCopy,summary);shell.append(hero);
    const note=document.createElement("div");note.className="rseen-settings-note";note.textContent="Important: disabling a service affects students immediately. Use maintenance mode only when you need to temporarily close the student portal.";shell.append(note);
    groups.forEach(group=>{
      const card=document.createElement("section");card.className="rseen-settings-card";card.dataset.settingsGroup=group.id;
      const head=document.createElement("div");head.className="rseen-settings-card-head";
      const headingCopy=document.createElement("div");
      const tag=document.createElement("span");tag.className="rseen-settings-eyebrow";tag.textContent=group.eyebrow;
      const h=document.createElement("h3");h.textContent=group.title;
      const p=document.createElement("p");p.textContent=group.description;
      headingCopy.append(tag,h,p);
      const count=document.createElement("span");count.className="rseen-settings-count";count.textContent=group.items.length+" "+(group.items.length===1?"control":"controls");
      head.append(headingCopy,count);card.append(head);
      const list=document.createElement("div");list.className="rseen-settings-list";
      group.items.forEach(([key,label,fallback,description])=>{
        const row=document.createElement("label");row.className="rseen-setting-control";
        const copy=document.createElement("span");copy.className="rseen-setting-copy";
        const strong=document.createElement("strong");strong.textContent=label;
        const small=document.createElement("small");small.textContent=description;
        const state=document.createElement("span");state.className="rseen-setting-state";
        const input=document.createElement("input");input.type="checkbox";input.name=key;input.checked=rows.has(key)?rows.get(key).setting_value===true:fallback;
        const track=document.createElement("span");track.className="rseen-switch";track.setAttribute("aria-hidden","true");
        const updateState=()=>{state.textContent=input.checked?"Enabled":"Disabled";state.classList.toggle("is-on",input.checked);};
        input.addEventListener("change",updateState);updateState();
        const toggle=document.createElement("span");toggle.className="rseen-setting-toggle";toggle.append(state,input,track);
        copy.append(strong,small);row.append(copy,toggle);list.append(row);
      });
      card.append(list);
      const footer=document.createElement("div");footer.className="rseen-settings-card-footer";
      const status=document.createElement("p");status.className="rseen-settings-status";status.setAttribute("role","status");status.textContent="Changes are not saved yet.";
      const save=document.createElement("button");save.type="button";save.className="btn btn-primary";save.textContent="Save "+group.title;
      save.addEventListener("click",async()=>{
        const changed=group.items.filter(([key,,fallback])=>{const input=card.querySelector('input[name="'+key+'"]');const original=rows.has(key)?rows.get(key).setting_value===true:fallback;return input.checked!==original;});
        if(!changed.length){status.textContent="Everything in this section is already up to date.";return;}
        const risky=changed.some(([key])=>["maintenance_mode","student_portal_enabled","assessments_enabled","payments_enabled","registration_enabled"].includes(key));
        if(risky&&!window.confirm("Apply these changes now? Some changes can immediately affect student access or submissions."))return;
        save.disabled=true;status.textContent="Saving this section…";
        const auth=await supabaseClient.auth.getSession();const admin=auth.data.session?.user;
        const payload=changed.map(([key,label,fallback,description])=>({setting_key:key,setting_value:card.querySelector('input[name="'+key+'"]').checked,description,updated_by:admin?.id||null,updated_at:new Date().toISOString()}));
        const saved=await supabaseClient.from("system_settings").upsert(payload,{onConflict:"setting_key"});
        if(saved.error){status.textContent="Not saved: "+saved.error.message;}
        else{
          payload.forEach(item=>rows.set(item.setting_key,{...item}));
          status.textContent="Saved successfully. This section is now up to date.";
          save.textContent="Saved";
          window.setTimeout(()=>{save.textContent="Save "+group.title;},1800);
        }
        save.disabled=false;
      });
      footer.append(status,save);card.append(footer);shell.append(card);
    });
    const adminSession=await supabaseClient.auth.getSession();
    if(adminSession.data.session?.user){
      const idLoginCard=await createRseenIdLoginPreferenceCard(adminSession.data.session.user.id,"administrator");
      shell.append(idLoginCard);
    }
    const refresh=document.createElement("button");refresh.type="button";refresh.className="btn btn-secondary rseen-settings-refresh";refresh.textContent="Reload settings from database";refresh.addEventListener("click",()=>renderAdminSystemSettings());
    shell.append(refresh);panelContent.append(shell);
  }

  async function getPlatformSetting(key,fallback){
    const result=await supabaseClient.rpc("get_rseen_public_setting",{p_key:key,p_default:fallback});
    if(result.error)return fallback;
    return result.data===null||result.data===undefined?fallback:result.data;
  }

  async function applyStudentEngineControls(){
    const maintenance=await getPlatformSetting("maintenance_mode",false);
    const enabled=await getPlatformSetting("student_portal_enabled",true);
    if(maintenance===true||enabled===false)throw new Error(maintenance===true?"RSEEN is temporarily under maintenance. Please check back later.":"The student portal is temporarily disabled by RSEEN.");
  }

  

    function addRseenListSearch(container, placeholder) {
    if (!container || container.dataset.rseenSearchReady === "true") return;
    container.dataset.rseenSearchReady = "true";
    const search = document.createElement("input");
    search.type = "search";
    search.className = "rseen-universal-list-search";
    search.placeholder = placeholder || "Search by full name…";
    search.setAttribute("aria-label", search.placeholder);
    search.autocomplete = "off";
    search.addEventListener("input", () => {
      const term = search.value.trim().toLocaleLowerCase();
      [...container.children].forEach(item => {
        if (!["ARTICLE","SECTION"].includes(item.tagName)) return;
        item.hidden = !!term && !item.textContent.toLocaleLowerCase().includes(term);
      });
    });
    container.parentNode.insertBefore(search, container);
  }

  function buildNav() {
    if (!sidebarNav) return;
    sidebarNav.innerHTML = "";
    const closeMenu = () => {
      document.getElementById("sidebar")?.classList.remove("is-open");
      const backdrop = document.getElementById("sidebar-backdrop");
      if (backdrop) backdrop.hidden = true;
      document.getElementById("panels-btn")?.setAttribute("aria-expanded","false");
    };
    const visiblePanels = currentPortal === PORTALS.student
      ? currentPortal.panels.filter(panel => !STUDENT_HIDDEN_PANEL_IDS.has(panel.id))
      : currentPortal.panels;
    const menuSearch = document.createElement("input");
    menuSearch.type = "search";
    menuSearch.className = "rseen-menu-search";
    menuSearch.placeholder = "Search menu…";
    menuSearch.setAttribute("aria-label", "Search dashboard menu");
    menuSearch.autocomplete = "off";
    sidebarNav.appendChild(menuSearch);
    const nameSearchWrap=document.createElement("div");
    nameSearchWrap.className="rseen-sidebar-name-search";
    const nameSearch=document.createElement("input");
    nameSearch.type="search";
    nameSearch.className="rseen-menu-search";
    nameSearch.placeholder="Search student by full name…";
    nameSearch.setAttribute("aria-label","Search student by full registered name");
    nameSearch.autocomplete="off";
    const nameSearchButton=document.createElement("button");
    nameSearchButton.type="button";
    nameSearchButton.className="btn btn-secondary";
    nameSearchButton.textContent="Find student";
    nameSearchButton.addEventListener("click",async()=>{
      const term=nameSearch.value.trim();
      const target=currentPortal===PORTALS.admin
        ? currentPortal.panels.find(panel=>panel.id==="monthly-performance")
        : currentPortal.panels.find(panel=>panel.id==="general-results");
      if(!target)return;
      await selectPanel(target);
      const field=currentPortal===PORTALS.admin
        ? panelContent.querySelector(".rseen-monthly-performance-search")
        : panelContent.querySelector(".rseen-universal-list-search");
      if(field){field.value=term;field.dispatchEvent(new Event("input",{bubbles:true}));field.focus();}
    });
    nameSearch.addEventListener("keydown",event=>{if(event.key==="Enter"){event.preventDefault();nameSearchButton.click();}});
    nameSearchWrap.append(nameSearch,nameSearchButton);
    sidebarNav.appendChild(nameSearchWrap);
    visiblePanels.forEach(panel => {
      const btn = document.createElement("button");
      btn.className = "nav-item";
      btn.type = "button";
      btn.textContent = panel.label;
      btn.dataset.panelId = panel.id;
      btn.setAttribute("aria-current","false");
      btn.addEventListener("click", () => {
        sidebarNav.querySelectorAll(".nav-item").forEach(item =>
          item.setAttribute("aria-current", item.dataset.panelId === panel.id ? "page" : "false")
        );
        selectPanel(panel);
        closeMenu();
      });
      sidebarNav.appendChild(btn);
    });
    menuSearch.addEventListener("input", () => {
      const term = menuSearch.value.trim().toLocaleLowerCase();
      sidebarNav.querySelectorAll(".nav-item").forEach(item => {
        item.hidden = !!term && !item.textContent.toLocaleLowerCase().includes(term);
      });
    });
  }

  const PANEL_GUIDANCE = {
student:{
overview:["Your academic command centre","Check monthly progress, subjects, payment status and deadlines. Start with any task marked pending."],
profile:["Your student identity","Keep your name and school details accurate. Your class, department and student code are protected identity details."],
"subject-selection":["Choose your eight monthly subjects","Select exactly eight subjects for your class and department. An active session and confirmed payment are required to save."],
"my-subjects":["Your personal subject library","Use each subject as your learning home. Review objectives, materials, activities and progress."],
assignments:["Practice and demonstrate understanding","Read instructions and deadlines before submitting. Save your work and confirm its submission status."],
tests:["Check what you have learned","Attempt tests in a quiet place with a stable connection. Use released feedback to improve."],
examinations:["Your formal monthly assessment","Read the instructions and time limit before starting. Submit your own work and avoid refreshing during an exam."],
"monthly-progress":["Your monthly activity tracker","Track your 8 tests, 8 examinations and 8 course activities from the 1st through the 20th. A new monthly session begins on the 1st of the next month."],
achievements:["Your academic milestones","Review achievements earned through finalized results and awards published by RSEEN."],
results:["Understand your academic performance","View your official category marks, weighted overall percentage and achievement level. Results are read-only; use Result Appeals & Academic Review if you believe a correction is needed."],
"monthly-marking":["Understand the monthly marking system","Eight selected subjects produce 24 monthly activities: 8 tests, 8 examinations and 8 course activities. Each test has 12 minutes and each examination has 30 minutes. Complete all activities from the 1st through the 20th. The new monthly session starts on the 1st of the next month; your final score uses the approved 25/70/5 weights."],
rewards:["Celebrate your academic progress","Check your award status and eligibility. Share bank details only through the secure platform when requested."],
scholarships:["Explore scholarship opportunities","Read eligibility rules and deadlines before applying. Submit accurate information and keep your application reference."],
certificates:["Your verified achievements","Check your name, class and session. Use the certificate verification details when sharing an issued certificate."],
announcements:["Important RSEEN updates","Check notices for deadlines, payment updates, results, rewards and messages."],
subscription:["Your monthly access and payment","Review the active session and ₦500 fee. Submit proof through the official process and wait for confirmation."],
help:["Get assistance from RSEEN","Describe the issue clearly, choose the correct category and include relevant evidence. Keep your ticket reference."],
settings:["Protect your account","Use a strong private login code. Never share it and always sign out on shared devices."]
},
admin:{
overview:["Your platform command centre","Review student activity, payment queues, active sessions and subject configuration. Resolve urgent setup issues first."],
students:["Manage student records responsibly","Verify identity and class placement before action. Keep private student information confidential."],
levels:["Configure levels and subjects","Maintain JSS1–JSS3, SSS1–SSS3, SSS departments and subject offerings. Check class and session before publishing."],
assignments:["Manage assignments and assessments","Set instructions, marks, schedules, durations and grading rules. Test the student experience before release."],
"question-bank":["Maintain a reliable question bank","Tag questions by class, subject, topic, difficulty and session. Review accuracy and answer keys before approval."],
"add-leader":["Welcome a new member of the RSEEN Leadership Council","Add a clear portrait, official position, biography, vision and responsibilities. Preview the profile before publishing."],
"edit-leader":["Keep the leadership directory accurate","Update appointments, photographs, biographies and videos. Unpublish a profile before removing it when a leader leaves office."],
courses:["Organise learning materials","Use clear titles, objectives and class/subject tags. Check links and files before publishing."],
results:["Review results before release","Check missing submissions, marking consistency and the approved 15/20/60/5 weighting. Verify scores before publishing rankings."],
"assessment-rules":["Protect the approved marking framework","Keep the approved Tests 25%, Examinations 70%, Courses 5% weighting, eight subjects and 1st–20th monthly assessment period consistent across student activities and result calculations."],
rewards:["Manage awards and payouts transparently","Confirm eligibility and payout details securely. Record each approval and payment outcome."],
scholarships:["Oversee scholarship applications","Publish transparent criteria and deadlines. Review applications consistently and document decisions."],
certificates:["Issue trustworthy certificates","Verify student identity, approved results and eligibility before issuing a unique certificate."],
subscription:["Review monthly payments","Match proof and reference details before confirming or rejecting a payment. Do not rely on screenshots alone."],
sessions:["Control the monthly academic cycle","Set each monthly session to start on the 1st and end on the 20th, with the ₦500 fee where applicable. The next session restarts on the 1st of the following month. Activate only after subjects and activities are ready."],
"external-exam-preparation":["Manage external exam preparation","Organise lawful resources by exam, class, subject and topic. Check quality and permissions before publishing."],
announcements:["Communicate clearly with students","Use a specific title, audience and deadline. Preview messages before sending."],
complaints:["Resolve student support cases","Prioritise urgent access, payment and exam issues. Keep responses respectful and documented."],
schools:["Coordinate schools and CBT centres","Verify centre contacts, location, capacity and availability before listing a venue."],
staff:["Control staff permissions","Give each staff member only the access needed for their role. Review access regularly."],
security:["Protect the platform and maintain accountability","Review security events and audit records when investigating important actions. Restrict evidence to authorised staff."],
settings:["Configure platform-wide rules carefully","Change one setting at a time, document why and test its effect before wider use."]
}
};
function addPanelGuidance(panel) {
  const portal = currentPortal === PORTALS.admin ? "admin" : "student";
  const guidance = PANEL_GUIDANCE[portal]?.[panel.id];
  if (!guidance || !panelContent) return;
  const hero = document.createElement("section");
  hero.className = "panel-guidance";
  const kicker = document.createElement("span");
  kicker.className = "panel-guidance-kicker";
  kicker.textContent = portal === "admin" ? "RSEEN ADMINISTRATION" : "YOUR LEARNING SPACE";
  const title = document.createElement("h3");
  title.textContent = guidance[0];
  const copy = document.createElement("p");
  copy.textContent = guidance[1];
  const tip = document.createElement("div");
  tip.className = "panel-guidance-tip";
  const label = document.createElement("strong");
  label.textContent = "RECOMMENDED NEXT STEP";
  const text = document.createElement("span");
  text.textContent = portal === "student"
    ? "Complete the task on this page, then check your progress and notifications."
    : "Verify records and settings on this page before publishing or approving changes.";
  tip.append(label,text);
  hero.append(kicker,title,copy,tip);
  panelContent.insertBefore(hero,panelContent.firstChild);
}

  function renderDashboardOverview(portal, data) {
    const isAdmin = portal === "admin";
    panelContent.innerHTML = "";
    const root = document.createElement("div");
    root.className = "dashboard-overview" + (isAdmin ? " admin-overview-v2" : "");
    const hero = document.createElement("section");
    hero.className = "overview-hero " + (isAdmin ? "overview-hero-admin" : "overview-hero-student");
    const copy = document.createElement("div");
    copy.className = "overview-hero-copy";
    const eyebrow = document.createElement("span");
    eyebrow.className = "overview-eyebrow";
    eyebrow.textContent = isAdmin ? "RSEEN • ADMINISTRATOR WORKSPACE" : "YOUR LEARNING SPACE";
    const heading = document.createElement("h2");
    heading.textContent = isAdmin ? "Welcome to your command centre." : "You’re building a stronger future.";
    const description = document.createElement("p");
    description.textContent = isAdmin
      ? "A clear view of your students, payments, academic sessions and daily operations — everything you need to guide RSEEN with confidence."
      : "Your learning journey starts here. Continue your monthly activities, track your progress and keep moving towards your academic goals.";
    const status = document.createElement("span");
    status.className = "overview-live-status";
    status.textContent = isAdmin ? "SECURE ADMINISTRATOR SESSION" : "● Secure account connected";
    copy.append(eyebrow, heading, description, status);
    // Reuse the exact student graduation photograph shown on the public welcome page.
    // Keep it decorative so it never obscures dashboard text or controls.
    const studentImage = document.createElement("img");
    studentImage.className = "overview-hero-student-image";
    studentImage.src = "/assets/file_000000005c4891f4be5e1d3ed83db0ab.png";
    studentImage.alt = "RSEEN students celebrating academic success";
    studentImage.loading = "eager";
    studentImage.decoding = "async";
    studentImage.setAttribute("fetchpriority", "high");
    hero.append(copy, studentImage);
    root.appendChild(hero);

    const stats = isAdmin ? [
      ["Registered students", data.students_total, "♙", "All student accounts"],
      ["Pending payments", data.payments_pending, "₦", "Awaiting review"],
      ["Confirmed payments", data.payments_confirmed, "✓", "Verified payments"],
      ["Rejected payments", data.payments_rejected, "!", "Payment decisions"],
      ["Active sessions", data.active_sessions, "◷", "Open academic cycles"],
      ["Active subjects", data.subjects_active, "▤", "Available subjects"],
      ["Subject offerings", data.subject_offerings, "⌘", "Configured class options"],
      ["Subject selections", data.subject_selections, "✓", "Student selections"]
    ] : [
      ["Selected subjects", (data.selected_subject_count ?? 0) + "/8", "▦", "Monthly subject selection"],
      ["Published activities", Number(data.activity_summary?.published || 0), "✓", "Ready for you to complete"],
      ["Graded activities", Number(data.activity_summary?.graded || 0), "↗", "Reviewed academic work"],
      ["Monthly access", data.payment_status === "confirmed" ? "Active" : "Pending", "₦", "₦500 monthly subscription"]
    ];
    const statGrid = document.createElement("div");
    statGrid.className = "overview-stat-grid";
    stats.forEach(([label, value, symbol, detail], index) => {
      const card = document.createElement("article");
      card.className = "overview-stat-card" + (index === 1 && isAdmin ? " overview-stat-highlight" : "");
      const top = document.createElement("div");
      top.className = "overview-stat-top";
      const icon = document.createElement("span");
      icon.className = "overview-stat-icon";
      icon.textContent = symbol;
      const caption = document.createElement("span");
      caption.className = "overview-stat-label";
      caption.textContent = label;
      top.append(icon, caption);
      const number = document.createElement("strong");
      number.className = "overview-stat-value";
      number.textContent = value === null || value === undefined || value === "" ? "—" : String(value);
      const foot = document.createElement("span");
      foot.className = "overview-stat-detail";
      foot.textContent = detail;
      card.append(top, number, foot);
      statGrid.appendChild(card);
    });
    root.appendChild(statGrid);

    if (!isAdmin) {
      const selected = Math.max(0, Math.min(8, Number(data.selected_subject_count || 0)));
      const progress = document.createElement("section");
      progress.className = "student-progress-panel";
      const progressHead = document.createElement("div");
      progressHead.className = "student-progress-heading";
      const progressTitle = document.createElement("div");
      const kicker = document.createElement("span");
      kicker.className = "overview-section-kicker";
      kicker.textContent = "YOUR MONTHLY PROGRESS";
      const title = document.createElement("h3");
      title.textContent = "Your learning journey";
      const summary = document.createElement("p");
      summary.textContent = selected + " of 8 subjects selected";
      progressTitle.append(kicker,title,summary);
      const ring = document.createElement("div");
      ring.className = "student-progress-ring";
      ring.style.setProperty("--progress", String(selected / 8 * 100) + "%");
      ring.setAttribute("role","img");
      ring.setAttribute("aria-label", selected + " of 8 subjects selected");
      const ringText = document.createElement("strong");
      ringText.textContent = selected + "/8";
      const ringLabel = document.createElement("small");
      ringLabel.textContent = "subjects";
      ring.append(ringText,ringLabel);
      progressHead.append(progressTitle,ring);
      const track = document.createElement("div");
      track.className = "student-progress-track";
      const fill = document.createElement("span");
      fill.style.width = String(selected / 8 * 100) + "%";
      track.append(fill);
      const milestones = document.createElement("div");
      milestones.className = "student-milestone-list";
      const milestonesData = [
        ["Student account", Boolean(data.student_code), "Your student identity"],
        ["Monthly payment", data.payment_status === "confirmed", "Subscription verification"],
        ["Subject selection", selected === 8, "Choose all 8 subjects"]
      ];
      milestonesData.forEach(([label,complete,detail]) => {
        const item = document.createElement("div");
        item.className = "student-milestone" + (complete ? " is-complete" : "");
        const mark = document.createElement("span");
        mark.className = "student-milestone-mark";
        mark.textContent = complete ? "✓" : "○";
        const copy = document.createElement("span");
        const strong = document.createElement("strong");
        strong.textContent = label;
        const small = document.createElement("small");
        small.textContent = detail;
        copy.append(strong,small);
        item.append(mark,copy);
        milestones.append(item);
      });
      progress.append(progressHead,track,milestones);
      root.appendChild(progress);
    }

    if (!isAdmin) {
      const activity = data.activity_summary || {};
      const result = data.latest_result || null;
      const intelligence = document.createElement("section");
      intelligence.className = "student-command-panel";
      const heading = document.createElement("div");
      heading.className = "student-command-heading";
      const headingCopy = document.createElement("div");
      const label = document.createElement("span");
      label.className = "overview-section-kicker";
      label.textContent = "STUDENT PERFORMANCE INTELLIGENCE";
      const title = document.createElement("h3");
      title.textContent = "Your activity at a glance";
      const subtitle = document.createElement("p");
      subtitle.textContent = "A live summary of your published work, submissions and academic standing.";
      headingCopy.append(label,title,subtitle);
      const refresh = document.createElement("button");
      refresh.type = "button";
      refresh.className = "student-command-refresh";
      refresh.textContent = "Refresh dashboard";
      refresh.addEventListener("click", () => selectPanel(currentPortal.panels.find(item => item.id === "overview")));
      heading.append(headingCopy,refresh);
      const metrics = document.createElement("div");
      metrics.className = "student-command-metrics";
      const metricItems = [
        ["Published tasks", Number(activity.published || 0), "Available activities"],
        ["Submitted", Number(activity.submitted || 0), "Work sent successfully"],
        ["Graded", Number(activity.graded || 0), "Reviewed by RSEEN"],
        ["Awaiting review", Number(activity.awaiting_review || 0), "Submitted, not yet graded"],
        ["Overdue", Number(activity.overdue || 0), "Published work past deadline"],
        ["Unread alerts", Number(data.unread_notifications || 0), "Updates waiting for you"]
      ];
      metricItems.forEach(([name,value,detail]) => {
        const card = document.createElement("article");
        card.className = "student-command-metric";
        const strong = document.createElement("strong");
        strong.textContent = String(value);
        const caption = document.createElement("span");
        caption.textContent = name;
        const note = document.createElement("small");
        note.textContent = detail;
        card.append(strong,caption,note);
        metrics.appendChild(card);
      });
      const resultCard = document.createElement("div");
      resultCard.className = "student-command-result";
      const resultCopy = document.createElement("div");
      const resultLabel = document.createElement("span");
      resultLabel.className = "overview-section-kicker";
      resultLabel.textContent = "LATEST APPROVED RESULT";
      const resultTitle = document.createElement("h4");
      resultTitle.textContent = result ? (Number(result.overall_percent || 0).toFixed(1) + "% overall performance") : "Your first result is on its way";
      const resultNote = document.createElement("p");
      resultNote.textContent = result
        ? (result.rating_band || "Performance recorded")
        : "Your approved monthly result will appear here after the administrator finalizes the session.";
      resultCopy.append(resultLabel,resultTitle,resultNote);
      const resultAction = document.createElement("button");
      resultAction.type = "button";
      resultAction.className = "overview-action-button";
      resultAction.textContent = "Open results →";
      resultAction.addEventListener("click", () => {
        const target = currentPortal && currentPortal.panels.find(item => item.id === "results");
        if (target) selectPanel(target);
      });
      resultCard.append(resultCopy,resultAction);
      intelligence.append(heading,metrics,resultCard);
      root.appendChild(intelligence);
    }

    const lower = document.createElement("div");
    lower.className = "overview-lower-grid";
    const focus = document.createElement("section");
    focus.className = "overview-feature-card";
    const focusKicker = document.createElement("span");
    focusKicker.className = "overview-section-kicker";
    focusKicker.textContent = isAdmin ? "ADMINISTRATOR PRIORITIES" : "YOUR NEXT STEPS";
    const focusTitle = document.createElement("h3");
    focusTitle.textContent = isAdmin ? "Your next important steps" : "Make progress this month";
    const focusText = document.createElement("p");
    focusText.textContent = isAdmin
      ? "Take action on the items that need attention, then move quickly to the RSEEN tools you use most."
      : "Confirm your monthly payment, select your eight subjects when enrolment opens, and complete your assignments, tests and examinations before the monthly deadline.";
    const actionRow = document.createElement("div");
    actionRow.className = "overview-action-row";
    const actions = isAdmin
      ? [["students","Student records"],["subscription","Review payments"],["sessions","Monthly sessions"],["question-bank","Question bank"],["results","Review results"],["complaints","Support inbox"]]
      : [["subject-selection","Choose subjects"],["tests","Tests"],["results","My results"]];
    actions.forEach(([id, label]) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "overview-action-button";
      button.textContent = label + " →";
      button.addEventListener("click", () => {
        const target = currentPortal && currentPortal.panels.find(item => item.id === id);
        if (target) selectPanel(target);
      });
      actionRow.appendChild(button);
    });
    focus.append(focusKicker, focusTitle, focusText, actionRow);

    const side = document.createElement("section");
    side.className = "overview-side-card";
    const sideKicker = document.createElement("span");
    sideKicker.className = "overview-section-kicker";
    sideKicker.textContent = isAdmin ? "PLATFORM SNAPSHOT" : "MONTHLY CHECK-IN";
    const sideTitle = document.createElement("h3");
    sideTitle.textContent = isAdmin ? "Platform health at a glance" : "Stay on track";
    const checklist = document.createElement("ul");
    checklist.className = "overview-checklist";
    const items = isAdmin
      ? [
          ["Payment queue", Number(data.payments_pending || 0) ? "Needs review" : "No pending payments", Number(data.payments_pending || 0) > 0],
          ["Academic sessions", Number(data.active_sessions || 0) ? "Session available" : "Set up a session", !Number(data.active_sessions || 0)],
          ["Subject catalogue", Number(data.subjects_active || 0) ? "Subjects configured" : "Add active subjects", !Number(data.subjects_active || 0)]
        ]
      : [
          ["Monthly payment", data.payment_status || "Not paid", data.payment_status !== "confirmed"],
          ["Subject selection", String(data.selected_subject_count ?? 0) + " of 8 selected", Number(data.selected_subject_count || 0) !== 8],
          ["Academic level", data.class_level || "Not assigned", !data.class_level]
        ];
    items.forEach(([label, value, needsAttention]) => {
      const li = document.createElement("li");
      const dot = document.createElement("span");
      dot.className = "overview-check-dot " + (needsAttention ? "is-pending" : "is-complete");
      dot.setAttribute("aria-hidden", "true");
      const words = document.createElement("span");
      words.className = "overview-check-copy";
      const strong = document.createElement("strong");
      strong.textContent = label;
      const small = document.createElement("small");
      small.textContent = value;
      words.append(strong, small);
      li.append(dot, words);
      checklist.appendChild(li);
    });
    side.append(sideKicker, sideTitle, checklist);
    lower.append(focus, side);
    root.appendChild(lower);
    // Expanded dashboard guidance: show the agreed monthly learning structure
    // to students, and practical management shortcuts to administrators.
    if (!document.getElementById("rseen-overview-upgrade-styles")) {
      const style = document.createElement("style");
      style.id = "rseen-overview-upgrade-styles";
      style.textContent = `
        .overview-month-plan,.overview-admin-guide{margin:18px 0;padding:20px;border:1px solid #dce6f0;border-radius:18px;background:linear-gradient(135deg,#f7fbff,#fff)}
        .overview-month-plan h3,.overview-admin-guide h3{margin:5px 0 8px;color:#173f6b}
        .overview-plan-grid,.overview-admin-guide-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin-top:14px}
        .overview-plan-item,.overview-admin-guide-item{padding:14px;border:1px solid #e2eaf2;border-radius:13px;background:#fff;min-width:0}
        .overview-plan-item strong,.overview-admin-guide-item strong{display:block;font-size:20px;color:#173f6b}
        .overview-plan-item span,.overview-admin-guide-item span{display:block;font-size:13px;font-weight:700;margin-top:4px}
        .overview-plan-item small,.overview-admin-guide-item small{display:block;color:#64748b;margin-top:5px;line-height:1.45}
        .overview-plan-actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px}
        .overview-plan-actions button{border:1px solid #cbd9e8;border-radius:9px;padding:9px 12px;background:#fff;color:#17436d;font-weight:700}
        .overview-guide-note{margin:12px 0 0;color:#52657a;font-size:13px;line-height:1.5}
        @media(max-width:700px){.overview-plan-grid,.overview-admin-guide-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.overview-month-plan,.overview-admin-guide{padding:15px}}
        @media(max-width:380px){.overview-plan-grid,.overview-admin-guide-grid{grid-template-columns:1fr}}
      `;
      document.head.appendChild(style);
    }
    if (!isAdmin) {
      const plan = document.createElement("section");
      plan.className = "overview-month-plan";
      const planKicker = document.createElement("span");
      planKicker.className = "overview-section-kicker";
      planKicker.textContent = "YOUR MONTHLY STUDY PLAN";
      const planTitle = document.createElement("h3");
      planTitle.textContent = "32 learning activities. One focused month.";
      const planIntro = document.createElement("p");
      planIntro.textContent = "After selecting your eight subjects, your monthly programme is organised into four activity types.";
      const planGrid = document.createElement("div");
      planGrid.className = "overview-plan-grid";
      [
        ["8","Tests","25% of your monthly score"],
        ["8","Examinations","70% of your monthly score"],
        ["8","Courses","5% of your monthly score"]
      ].forEach(([count,name,weight]) => {
        const item = document.createElement("article");
        item.className = "overview-plan-item";
        const number = document.createElement("strong"); number.textContent = count;
        const label = document.createElement("span"); label.textContent = name;
        const detail = document.createElement("small"); detail.textContent = weight;
        item.append(number,label,detail); planGrid.append(item);
      });
      const planNote = document.createElement("p");
      planNote.className = "overview-guide-note";
      planNote.textContent = "The monthly assessment period runs from the 1st through the 20th (20 days). Results are prepared and published after the deadline, and the next monthly session begins on the 1st of the following month. Your dashboard only shows tasks actually published for your account; unpublished activities are not counted as available work.";
      const planActions = document.createElement("div");
      planActions.className = "overview-plan-actions";
      [["tests","Open tests"],["examinations","Open examinations"]].forEach(([id,label]) => {
        const button = document.createElement("button"); button.type = "button"; button.textContent = label;
        button.addEventListener("click", () => { const target = currentPortal?.panels.find(item => item.id === id); if (target) selectPanel(target); });
        planActions.append(button);
      });
      plan.append(planKicker,planTitle,planIntro,planGrid,planNote,planActions);
      root.appendChild(plan);
    } else {
      const guide = document.createElement("section");
      guide.className = "overview-admin-guide";
      const guideKicker = document.createElement("span");
      guideKicker.className = "overview-section-kicker";
      guideKicker.textContent = "ADMINISTRATION WORKFLOW";
      const guideTitle = document.createElement("h3");
      guideTitle.textContent = "Keep the monthly programme moving";
      const guideIntro = document.createElement("p");
      guideIntro.textContent = "Use these checkpoints to manage enrolment, learning activities, results and student support in the right order.";
      const guideGrid = document.createElement("div");
      guideGrid.className = "overview-admin-guide-grid";
      [
        ["01","Student records","Check class placement, profile details and account status.","students"],
        ["02","Payments","Review evidence and confirm eligible monthly subscriptions.","subscription"],
        ["03","Subjects & sessions","Check the active session and subject catalogue before enrolment.","sessions"],
        ["04","Assessments","Review questions and publish the correct monthly activities.","question-bank"],
        ["05","Results & awards","Approve scores, review rankings and record champion gifts.","results"],
        ["06","Student support","Respond to complaints and follow up unresolved tickets.","complaints"]
      ].forEach(([number,name,detail,id]) => {
        const item = document.createElement("article"); item.className = "overview-admin-guide-item";
        const num = document.createElement("strong"); num.textContent = number;
        const label = document.createElement("span"); label.textContent = name;
        const note = document.createElement("small"); note.textContent = detail;
        const action = document.createElement("button"); action.type = "button"; action.className = "overview-action-button"; action.textContent = "Open →";
        action.addEventListener("click", () => { const target = currentPortal?.panels.find(panel => panel.id === id); if (target) selectPanel(target); });
        item.append(num,label,note,action); guideGrid.append(item);
      });
      const guideNote = document.createElement("p"); guideNote.className = "overview-guide-note";
      guideNote.textContent = "Dashboard figures come from protected administrator data. If a count is unavailable, open the relevant management panel to inspect the underlying records.";
      guide.append(guideKicker,guideTitle,guideIntro,guideGrid,guideNote);
      root.appendChild(guide);
    }

    const note = document.createElement("p");
    note.className = "overview-data-note";
    note.textContent = isAdmin
      ? "Figures are supplied by the protected RSEEN administrator summary."
      : "Your summary is loaded from your secure student account. Information updates when the dashboard is refreshed.";
    root.appendChild(note);
    panelContent.appendChild(root);
    if (isAdmin) loadAdminOverviewExtras(root);
  }

  async function loadAdminOverviewExtras(root) {
    const section=document.createElement("section");
    section.className="admin-overview-operations";
    const header=document.createElement("div");
    header.className="admin-overview-operations-head";
    const title=document.createElement("h3");title.textContent="Administrator action centre";
    const refresh=document.createElement("button");refresh.type="button";refresh.className="btn btn-secondary";refresh.textContent="Refresh";
    header.append(title,refresh);
    const grid=document.createElement("div");grid.className="admin-operations-grid";
    const activity=document.createElement("div");activity.className="admin-activity-feed";
    section.append(header,grid,activity);root.append(section);
    const targets=[
      ["Pending question reviews","question-bank","question_bank_items","is_approved",false],
      ["Unpublished activities","assignments","academic_activities","is_published",false],
      ["Open support tickets","complaints","support_tickets","status","open"]
    ];
    const makeOperationCard=(label,value,description,panelId)=>{
      const card=document.createElement("article");card.className="admin-operation-card";
      const labelEl=document.createElement("span");labelEl.className="admin-operation-label";labelEl.textContent=label;
      const valueEl=document.createElement("strong");valueEl.className="admin-operation-value";valueEl.textContent=value;
      const detail=document.createElement("small");detail.textContent=description;
      const action=document.createElement("button");action.type="button";action.className="btn btn-secondary";action.textContent="Open panel";
      action.addEventListener("click",()=>{const target=currentPortal?.panels.find(item=>item.id===panelId);if(target)selectPanel(target);});
      card.append(labelEl,valueEl,detail,action);return card;
    };
    async function load(){
      refresh.disabled=true;refresh.textContent="Refreshing…";
      grid.innerHTML="<p>Loading operational checks…</p>";activity.innerHTML="";
      try{
        const results=await Promise.all([
          supabaseClient.from("question_bank_items").select("id",{count:"exact",head:true}).eq("is_approved",false),
          supabaseClient.from("academic_activities").select("id",{count:"exact",head:true}).eq("is_published",false),
          supabaseClient.from("support_tickets").select("id",{count:"exact",head:true}).eq("status","open"),
          supabaseClient.from("audit_logs").select("id,action,entity_type,created_at",{count:"exact"}).order("created_at",{ascending:false}).limit(6)
        ]);
        grid.innerHTML="";
        const labels=["Pending question reviews","Unpublished activities","Open support tickets"];
        results.slice(0,3).forEach((result,index)=>{
          if(result.error){grid.append(makeOperationCard(labels[index],"Unavailable","Could not load this count",targets[index][1]));return;}
          grid.append(makeOperationCard(labels[index],String(result.count??0),result.count?"Requires administrator attention":"Nothing waiting here",targets[index][1]));
        });
        const feedTitle=document.createElement("h3");feedTitle.textContent="Recent administrator activity";activity.append(feedTitle);
        const logResult=results[3];
        if(logResult.error){const p=document.createElement("p");p.textContent="Activity history is temporarily unavailable.";activity.append(p);}
        else if(!logResult.data?.length){const p=document.createElement("p");p.textContent="No administrator activity has been recorded yet.";activity.append(p);}
        else{
          const list=document.createElement("ul");list.className="admin-activity-list";
          logResult.data.forEach(entry=>{
            const item=document.createElement("li");
            const action=document.createElement("strong");action.textContent=String(entry.action||"Administrator action").replaceAll("_"," ");
            const meta=document.createElement("small");meta.textContent=[entry.entity_type||"Platform",entry.created_at?new Date(entry.created_at).toLocaleString():"Date unavailable"].join(" · ");
            item.append(action,meta);list.append(item);
          });
          activity.append(list);
        }
      }catch(error){
        grid.innerHTML="";const p=document.createElement("p");p.textContent="Operational checks could not be loaded. Refresh the dashboard and try again.";grid.append(p);
      }finally{refresh.disabled=false;refresh.textContent="Refresh";}
    }
    refresh.addEventListener("click",load);
    await load();
  }


  async function renderManualQuestionBankPanel(preselectedType = null) {
    // Append the question-bank tools below the live assessment controls in the Assessment Management Centre.
    const intro=document.createElement("p");
    intro.textContent="Create, review and publish questions written by an administrator. New questions remain unapproved until an administrator reviews them.";
    const chatButton=document.createElement("button");
    chatButton.type="button";chatButton.className="btn btn-secondary";
    const chatKind=preselectedType||"assignment";
    const chatLabel=chatKind==="examination"?"examination paper":chatKind==="test"?"class test":"assignment";
    chatButton.textContent="Open ChatGPT to help draft "+(chatKind==="examination"?"Examination":chatKind==="test"?"Test":"Assignment")+" questions";
    chatButton.addEventListener("click",()=>{
      const prompt="Help me prepare an educational "+chatLabel+" for RSEEN. Ask me for the class level, subject, difficulty, number of questions, duration and marking scheme if missing. Produce original age-appropriate questions and a separate answer key/marking guide for the administrator. Do not claim the questions are officially approved. Format the output clearly for an administrator to review and manually enter into the RSEEN question bank.";
      window.open("https://chatgpt.com/?q="+encodeURIComponent(prompt),"_blank","noopener,noreferrer");
    });
    const form=document.createElement("form");form.className="auth-form admin-record-card";
    const status=document.createElement("p");status.setAttribute("role","status");
    const field=(labelText,type="text",required=true)=>{
      const wrap=document.createElement("div");wrap.className="form-field";
      const label=document.createElement("label");label.textContent=labelText;
      const input=document.createElement(type==="textarea"?"textarea":"input");
      if(type!=="textarea")input.type=type;
      input.required=required;input.style.width="100%";wrap.append(label,input);form.append(wrap);return input;
    };
    const selectField=(labelText,options)=>{
      const wrap=document.createElement("div");wrap.className="form-field";
      const label=document.createElement("label");label.textContent=labelText;
      const select=document.createElement("select");select.required=true;select.style.width="100%";
      options.forEach(([value,labelText])=>{const option=document.createElement("option");option.value=value;option.textContent=labelText;select.append(option);});
      wrap.append(label,select);form.append(wrap);return select;
    };
    const sessionSelect=selectField("Monthly session",[]);
    const offeringSelect=selectField("Class and subject",[]);
    const activity=selectField("Assessment category",[["test","Test"],["examination","Examination"]]);
    if(preselectedType) activity.value=preselectedType;
    const questionType=selectField("Question format",[["multiple_choice","Multiple choice"],["short_answer","Short answer"],["essay","Essay"]]);
    const question=field("Question text","textarea");
    const optionFields=["Option A","Option B","Option C","Option D"].map(label=>field(label,"text",false));
    const answer=field("Correct answer / marking guide","textarea");
    const keywords=field("Accepted keywords (comma-separated; used for automatic assignment marking)","textarea",false);
    const explanation=field("Explanation (optional)","textarea",false);
    const difficulty=selectField("Difficulty",[["easy","Easy"],["medium","Medium"],["hard","Hard"]]);
    const marks=field("Marks","number");marks.min="1";marks.value="1";
    const submit=document.createElement("button");submit.type="submit";submit.className="btn btn-primary";submit.textContent="Save Manual Question";
    form.append(submit,status);
    const optionWraps=optionFields.map(x=>x.parentElement);
    const updateOptions=()=>{optionWraps.forEach(w=>w.hidden=questionType.value!=="multiple_choice");};
    const objectiveOptions=Array.from(questionType.options).filter(option=>["multiple_choice","true_false"].includes(option.value));
    const syncQuestionFormat=()=>{updateOptions();};
    questionType.addEventListener("change",updateOptions);activity.addEventListener("change",syncQuestionFormat);syncQuestionFormat();
    panelContent.append(intro,chatButton,form);
    const [sessions,offerings]=await Promise.all([
      supabaseClient.from("monthly_sessions").select("id,title,status").order("starts_on",{ascending:false}).limit(30),
      supabaseClient.from("subject_offerings").select("id,class_level,department,session_id,subjects(name)").eq("is_active",true).limit(500)
    ]);
    if(sessions.error||offerings.error){status.textContent="Could not load sessions or subjects: "+(sessions.error||offerings.error).message;return;}
    (sessions.data||[]).forEach(row=>{const o=document.createElement("option");o.value=row.id;o.textContent=row.title+(row.status==="active"?" (Active)":"");sessionSelect.append(o);});
    const refreshOfferings=()=>{
      offeringSelect.innerHTML="";
      const rows=(offerings.data||[]).filter(row=>row.session_id===sessionSelect.value);
      rows.forEach(row=>{const o=document.createElement("option");o.value=row.id;o.textContent=row.class_level+(row.department?" • "+row.department:"")+" • "+(row.subjects?.name||"Subject");offeringSelect.append(o);});
      if(!rows.length){const o=document.createElement("option");o.value="";o.textContent="No active subject offerings in this session";offeringSelect.append(o);}
    };
    sessionSelect.addEventListener("change",refreshOfferings);refreshOfferings();
    submit.disabled=!sessionSelect.value||!offeringSelect.value;
    sessionSelect.addEventListener("change",()=>{submit.disabled=!sessionSelect.value||!offeringSelect.value;});
    offeringSelect.addEventListener("change",()=>{submit.disabled=!sessionSelect.value||!offeringSelect.value;});
    form.addEventListener("submit",async event=>{
      event.preventDefault();submit.disabled=true;status.textContent="Saving manual question…";
      const choices=questionType.value==="multiple_choice"?optionFields.map(x=>x.value.trim()):[];
      if(questionType.value==="multiple_choice"&&choices.some(x=>!x)){status.textContent="Enter all four multiple-choice options.";submit.disabled=false;return;}
      const {data:{session}}=await supabaseClient.auth.getSession();
      const saved=await supabaseClient.from("question_bank_items").insert({
        session_id:sessionSelect.value,subject_offering_id:offeringSelect.value,activity_type:activity.value,
        question_text:question.value.trim(),question_type:questionType.value,options:choices,
        answer_key:{
          answer:answer.value.trim(),
          ...(keywords.value.trim()?{keywords:keywords.value.split(/[,;\n]/).map(value=>value.trim()).filter(Boolean)}:{})
        },explanation:explanation.value.trim()||null,
        difficulty:difficulty.value,marks:Number(marks.value),is_approved:false,is_active:true,
        created_by:session?.user?.id||null
      });
      if(saved.error){status.textContent="Question not saved: "+saved.error.message;submit.disabled=false;return;}
      status.textContent="Manual question saved as Pending Approval.";
      question.value="";optionFields.forEach(x=>x.value="");answer.value="";keywords.value="";explanation.value="";
      submit.disabled=false;await loadManualQuestionQueue();
    });
    const queueTitle=document.createElement("h3");queueTitle.textContent="Manual questions — review and approval";panelContent.append(queueTitle);
    await loadManualQuestionQueue();
  }

  async function loadManualQuestionQueue(){
    const old=panelContent.querySelector("#manual-question-queue");if(old)old.remove();
    const queue=document.createElement("section");queue.id="manual-question-queue";queue.className="admin-results-queue";
    const heading=document.createElement("h3");heading.textContent="Question review and bulk approval";
    const chatgptActions=document.createElement("div");chatgptActions.className="admin-action-row";
    const chatgptButton=document.createElement("button");chatgptButton.type="button";chatgptButton.className="btn btn-primary";chatgptButton.textContent="Open ChatGPT – Prepare Next Month";
    const copyPromptButton=document.createElement("button");copyPromptButton.type="button";copyPromptButton.className="btn btn-secondary";copyPromptButton.textContent="Copy RSEEN Prompt";
    const rseenMonthlyPrompt = [
      "You are helping prepare the RSEEN (Rulconder Student Educational Examination Nation) monthly question bank. Read and follow every rule below. Do not claim that anything has been saved, approved, or published unless you actually have authorised access and verify it.",
      "",
      "GOAL: Prepare the complete question bank for the next monthly session in one organised batch, covering every active class and subject offering selected by the RSEEN administrator. Ask only for the target month/session if it is not supplied. Do not silently omit a class, department, or subject. First produce a coverage checklist and counts, then prepare the content.",
      "",
      "CLASSES: JSS 1, JSS 2, JSS 3, SSS 1, SSS 2, SSS 3. For JSS, use the exact active JSS subject list configured in RSEEN; do not add senior departments to JSS. For SSS, keep the three departments separate: Arts, Commercial, and Science. Each SSS department must have exactly 8 active subjects. Use the exact active subject offerings configured in RSEEN as the source of truth; do not create a General department or extra subjects.",
      "",
      "SSS SUBJECTS:",
      "Arts: English Language, Mathematics, Civic Education, Government, History, Literature in English, Geography, French, Christian Religious Studies.",
      "Commercial: English Language, Mathematics, Accounting, Commerce, Economics, Marketing, Data Processing, Business Studies, Civic Education.",
      "Science: English Language, Mathematics, Biology, Chemistry, Physics, Further Mathematics, Agricultural Science, Computer Studies, Geography.",
      "",
      "QUESTION COUNTS FOR EACH ACTIVE SUBJECT OFFERING: 2 assignment questions, 20 test questions, and 40 examination questions. Keep all three assessment types clearly separated. This means 62 question records per subject offering. Do not stop after one subject; finish all subjects and all classes in the requested batch.",
      "",
      "ASSIGNMENTS: Use original, level-appropriate written/theory or practical-response prompts, with clear instructions, marks, expected answer points, and a marking rubric. For each question include answer_key.answer and answer_key.keywords (an array of essential accepted subject terms or phrases). Keywords must be specific to the question, not generic filler. Do not turn assignments into multiple-choice questions unless specifically asked.",
      "",
      "TESTS AND EXAMINATIONS: Every test and examination question must be a complete objective multiple-choice question with exactly FOUR meaningful answer options labelled A, B, C, and D. Never use placeholder options such as '(Objective)', 'Option A', or repeated filler. Include one correct answer letter, a concise explanation, and an appropriate mark for every question. Ensure the options are actually written out and are not blank.",
      "",
      "QUALITY RULES: Create original questions specifically for the exact class, level, department, and subject. Match the Nigerian curriculum and age/academic level, with sensible preparation for BECE, WAEC, NECO and JAMB where appropriate. Use moderate, fair difficulty unless the administrator requests otherwise. Avoid copying questions from another class or merely changing the class label. Avoid repeating the same question, concept, stem, or answer pattern within a subject. Ensure one unambiguously correct answer, plausible distractors, accurate keys, and explanations that teach the concept. Check spelling, calculations, dates, facts, and syllabus suitability. For calculations, show a reliable explanation. Do not invent official endorsement.",
      "",
      "RSEEN MONTHLY RULES: Monthly session runs from the 1st through the 20th. Monthly subscription is ₦500. New result weighting: Tests 25%, Examinations 70%, Courses 5%. Each student selects exactly 8 subjects. Tests, examinations and courses cover all 8 selected subjects. Tests are 20 questions in 12 minutes; examinations are 40 questions in 30 minutes. Unsubmitted tests and examinations receive zero when the monthly session closes.",
      "",
      "OUTPUT / IMPORT READINESS: Organise output by class, then (for SSS) department, then subject, then activity type. For every record provide: class_level, department (blank for JSS), subject_name, activity_type, question_text, question_type, options (for objective questions as four labelled options A-D), answer_key, explanation, difficulty, and marks. For assignments also provide expected_answer_points and marking_rubric. Keep answer keys and marking guides in an administrator-only section; never expose them in the student-facing question text. Provide a machine-readable JSON batch or SQL/import script only after confirming the actual RSEEN schema and IDs. Never invent session IDs, subject_offering IDs, or claim direct database insertion without authorised connected access.",
      "",
      "COMPLETION CHECK: At the end, report a coverage matrix for all six classes and the three SSS departments, with counts of assignment/test/examination records and totals. Validate every objective question has exactly four non-empty options, a valid A-D answer key, and an explanation. Validate assignment questions have marking guides. Identify any missing or incomplete subject explicitly. Do not say '100% complete' unless the counts and validation checks prove it.",
      "",
      "Start by asking me for the target month/session only if I have not supplied it. Then prepare the entire batch in manageable parts while preserving the complete coverage checklist until every required class and subject is finished."
    ].join("\n");
    chatgptButton.addEventListener("click",()=>{const target="https://chatgpt.com/?q="+encodeURIComponent(rseenMonthlyPrompt);window.open(target,"_blank","noopener,noreferrer");});
    copyPromptButton.addEventListener("click",async()=>{try{await navigator.clipboard.writeText(rseenMonthlyPrompt);copyPromptButton.textContent="Prompt copied";setTimeout(()=>{copyPromptButton.textContent="Copy RSEEN Prompt";},2200);}catch(e){const field=document.createElement("textarea");field.value=rseenMonthlyPrompt;field.setAttribute("readonly","");field.style.position="fixed";field.style.opacity="0";document.body.append(field);field.select();const copied=document.execCommand("copy");field.remove();copyPromptButton.textContent=copied?"Prompt copied":"Copy failed – open ChatGPT button";setTimeout(()=>{copyPromptButton.textContent="Copy RSEEN Prompt";},2600);}});
    chatgptActions.append(chatgptButton,copyPromptButton);
    const guidance=document.createElement("p");guidance.textContent="Review the question, options, answer key and explanation before approval. Bulk approval applies only to active, pending questions matching the selected session, category and subject.";
    const filters=document.createElement("div");filters.className="admin-action-row";
    const sessionSelect=document.createElement("select");sessionSelect.className="form-control";sessionSelect.setAttribute("aria-label","Filter by monthly session");
    const typeSelect=document.createElement("select");typeSelect.className="form-control";typeSelect.setAttribute("aria-label","Filter by assessment category");
    [["all","All categories"],["assignment","Assignment"],["test","Test"],["examination","Examination"]].forEach(([v,l])=>{const o=document.createElement("option");o.value=v;o.textContent=l;typeSelect.append(o);});
    const offeringSelect=document.createElement("select");offeringSelect.className="form-control";offeringSelect.setAttribute("aria-label","Filter by class and subject");
    const sessions=await supabaseClient.from("monthly_sessions").select("id,title,starts_on,ends_on,status").order("starts_on",{ascending:false}).limit(50);
    const offerings=await supabaseClient.from("subject_offerings").select("id,session_id,class_level,department,subjects(name)").eq("is_active",true).limit(1000);
    if(sessions.error||offerings.error){queue.textContent="Could not load question filters: "+(sessions.error?.message||offerings.error?.message);panelContent.append(queue);return;}
    (sessions.data||[]).forEach((row,i)=>{const o=document.createElement("option");o.value=row.id;o.textContent=row.title;sessionSelect.append(o);if(i===0)o.selected=true;});
    const refreshOfferingOptions=()=>{offeringSelect.innerHTML="";const all=document.createElement("option");all.value="all";all.textContent="All subjects";offeringSelect.append(all);(offerings.data||[]).filter(x=>x.session_id===sessionSelect.value).forEach(x=>{const o=document.createElement("option");o.value=x.id;o.textContent=x.class_level+(x.department?" · "+x.department:"")+" · "+(x.subjects?.name||"Subject");offeringSelect.append(o);});};
    sessionSelect.addEventListener("change",()=>{refreshOfferingOptions();loadRows();});
    typeSelect.addEventListener("change",loadRows);offeringSelect.addEventListener("change",loadRows);refreshOfferingOptions();
    filters.append(sessionSelect,typeSelect,offeringSelect);
    const summary=document.createElement("p");summary.setAttribute("role","status");
    const actions=document.createElement("div");actions.className="admin-action-row";
    const publishSelected=document.createElement("button");publishSelected.type="button";publishSelected.className="btn btn-primary";publishSelected.textContent="Publish Selected Assessment Now";
    const publishAll=document.createElement("button");publishAll.type="button";publishAll.className="btn btn-secondary";publishAll.textContent="Approve & Publish All Class & Subject Questions";
    const refresh=document.createElement("button");refresh.type="button";refresh.className="btn btn-secondary";refresh.textContent="Refresh question bank";
    actions.append(publishSelected,publishAll,refresh);
    const cards=document.createElement("div");cards.className="admin-results-queue";
    let pendingCountCache=0;
    let currentRows=[];
    queue.append(heading,guidance,filters,summary,actions,cards);panelContent.append(queue);
    const safeText=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
    function applyFilters(query){
      query=query.eq("session_id",sessionSelect.value);
      if(typeSelect.value!=="all")query=query.eq("activity_type",typeSelect.value);
      if(offeringSelect.value!=="all")query=query.eq("subject_offering_id",offeringSelect.value);
      return query;
    }
    async function loadRows(){
      cards.innerHTML="<p>Loading question bank…</p>";publishAll.disabled=true;
      if(!sessionSelect.value){cards.textContent="No monthly sessions are available.";summary.textContent="";return;}
      const [result,pendingCount]=await Promise.all([
        applyFilters(supabaseClient.from("question_bank_items").select("id,question_text,activity_type,question_type,options,answer_key,explanation,difficulty,marks,is_approved,is_active,created_at,subject_offering_id,subject_offerings(class_level,department,subjects(name))").order("created_at",{ascending:false}).limit(1000)),
        applyFilters(supabaseClient.from("question_bank_items").select("id",{count:"exact",head:true}).eq("is_active",true).eq("is_approved",false))
      ]);
      if(result.error||pendingCount.error){cards.textContent="Could not load questions: "+(result.error?.message||pendingCount.error?.message);summary.textContent="Question-bank loading failed. Check your administrator connection and tap Refresh question bank.";publishAll.disabled=false;publishSelected.disabled=false;return;}
      const rows=result.data||[];currentRows=rows;const pending=pendingCount.count||0;pendingCountCache=pending;const approved=rows.filter(x=>x.is_active&&x.is_approved).length;const inactive=rows.filter(x=>!x.is_active).length;
      publishAll.disabled=!sessionSelect.value;
      summary.textContent=rows.length+" question(s) shown · "+pending+" pending in the full selection · "+approved+" approved shown · "+inactive+" inactive shown"+(rows.length===1000?" · Showing the latest 1,000; narrow the filters for a complete review.":"");
      
      if(rows.length===1000)summary.textContent+=" Bulk approval is paused; narrow the filters until all matching questions are visible before approving.";
      cards.innerHTML="";
      if(!rows.length){cards.textContent="No questions match this selection.";return;}
      rows.forEach(item=>{
        const card=document.createElement("article");card.className="admin-record-card";
        const subject=item.subject_offerings;const subjectName=subject?(subject.class_level+(subject.department?" · "+subject.department:"")+" · "+(subject.subjects?.name||"Subject")):"Subject not linked";
        const title=document.createElement("strong");title.textContent=item.question_text;
        const meta=document.createElement("p");meta.textContent=subjectName+" · "+item.activity_type.toUpperCase()+" · "+item.question_type.replace(/_/g," ")+" · "+item.difficulty+" · "+item.marks+" mark(s) · "+(item.is_active?(item.is_approved?"Approved":"Pending approval"):"Inactive");
        card.append(title,meta);
        if(item.question_type==="multiple_choice"&&Array.isArray(item.options)){const list=document.createElement("ol");item.options.forEach((option,i)=>{const li=document.createElement("li");const optionLabel=option&&typeof option==="object"?(option.label||String.fromCharCode(65+i)):String.fromCharCode(65+i);const optionText=option&&typeof option==="object"?(option.text??option.value??""):option;li.textContent=optionLabel+". "+String(optionText);list.append(li);});card.append(list);}
        const answer=document.createElement("p");answer.textContent="Answer / marking guide: "+(item.answer_key?.answer||JSON.stringify(item.answer_key||{}));card.append(answer);
        if(item.explanation){const explanation=document.createElement("p");explanation.textContent="Explanation: "+item.explanation;card.append(explanation);}
        const rowActions=document.createElement("div");rowActions.className="admin-action-row";
        const approval=document.createElement("button");approval.type="button";approval.className="btn btn-secondary";approval.textContent=item.is_approved?"Revoke approval":"Approve";
        approval.disabled=!item.is_active;
        approval.onclick=async()=>{approval.disabled=true;const auth=await supabaseClient.auth.getSession();const userId=auth.data.session?.user?.id;if(!userId){meta.textContent="Your admin session expired. Sign in again.";approval.disabled=false;return;}const update=await supabaseClient.from("question_bank_items").update({is_approved:!item.is_approved,reviewed_by:userId,reviewed_at:new Date().toISOString()}).eq("id",item.id);if(update.error){meta.textContent="Approval update failed: "+update.error.message;approval.disabled=false;}else await loadRows();};
        const active=document.createElement("button");active.type="button";active.className="btn btn-secondary";active.textContent=item.is_active?"Deactivate":"Reactivate";
        active.onclick=async()=>{active.disabled=true;const update=await supabaseClient.from("question_bank_items").update({is_active:!item.is_active}).eq("id",item.id);if(update.error){meta.textContent="Status update failed: "+update.error.message;active.disabled=false;}else await loadRows();};
        rowActions.append(approval,active);card.append(rowActions);cards.append(card);
      });
    }
    async function publishSelectedAssessmentNow(){
      const sessionId=sessionSelect.value;
      const kind=typeSelect.value;
      const offeringId=offeringSelect.value;
      if(!sessionId||!["assignment","test","examination"].includes(kind)||!offeringId||offeringId==="all"){
        summary.textContent="Choose one monthly session, one assessment category and one class/subject before publishing.";
        return;
      }
      const session=(sessions.data||[]).find(x=>x.id===sessionId);
      const offering=(offerings.data||[]).find(x=>x.id===offeringId);
      if(!session||!offering||offering.session_id!==sessionId){
        summary.textContent="The selected session or subject is no longer available. Refresh the question bank and try again.";
        return;
      }
      const label=kind.charAt(0).toUpperCase()+kind.slice(1);
      const subjectLabel=offering.class_level+(offering.department?" "+offering.department:"")+" · "+(offering.subjects?.name||"Subject");
      if(!window.confirm("Publish the "+label.toLowerCase()+" for "+subjectLabel+" now? It will become available to students who selected this subject in "+session.title+"."))return;
      publishSelected.disabled=true;
      publishAll.disabled=true;
      summary.textContent="Validating questions and publishing "+label.toLowerCase()+"…";
      try{
        const result=await supabaseClient.rpc("admin_publish_rseen_assessments",{
          p_session_id:sessionId,
          p_subject_offering_id:offeringId,
          p_activity_type:kind,
          p_publish_all:false
        });
        if(result.error)throw result.error;
        const data=result.data||{};
        if(data.success!==true)throw new Error(data.message||"The server did not confirm publication.");
        summary.textContent=(data.message||label+" published successfully.")+" Students who selected this subject will see it on their dashboard.";
        await loadRows();
      }catch(error){
        console.error("RSEEN selected assessment publish failed:",error);
        summary.textContent="Could not publish: "+(error?.message||"Please refresh and try again.");
      }finally{
        publishSelected.disabled=false;
        publishAll.disabled=false;
      }
    }
    async function publishQuestionGroups(){
      const sessionId=sessionSelect.value;
      const session=(sessions.data||[]).find(x=>x.id===sessionId);
      if(!session){summary.textContent="Select a valid monthly session first.";return;}
      if(!window.confirm("Approve and publish every complete Assignment, Test and Examination set across all active classes and subjects in "+session.title+"? Each complete set will be published immediately. Incomplete sets will remain unpublished."))return;
      publishSelected.disabled=true;
      publishAll.disabled=true;
      refresh.disabled=true;
      summary.textContent="The server is validating and publishing all complete class and subject assessment sets. Please keep this page open…";
      try{
        const result=await supabaseClient.rpc("admin_publish_rseen_assessments",{
          p_session_id:sessionId,
          p_subject_offering_id:null,
          p_activity_type:null,
          p_publish_all:true
        });
        if(result.error)throw result.error;
        const data=result.data||{};
        if(data.success!==true)throw new Error(data.message||"The server did not confirm bulk publication.");
        summary.textContent=(data.message||"Bulk publication completed.")+" Student dashboards will show published assessments for their selected subjects.";
        await loadRows();
      }catch(error){
        console.error("RSEEN bulk assessment publish failed:",error);
        summary.textContent="Bulk publication failed: "+(error?.message||"Please refresh and try again.");
      }finally{
        publishSelected.disabled=false;
        publishAll.disabled=false;
        refresh.disabled=false;
      }
    }
    publishSelected.onclick=async()=>{await publishSelectedAssessmentNow();};
    publishAll.onclick=async()=>{await publishQuestionGroups();};
    refresh.onclick=loadRows;await loadRows();
  }

  async function renderStudentAiContentPanel(panelId) {
    if(await getPlatformSetting("assessments_enabled",true)===false)return renderMessage("Student assessments are temporarily paused by RSEEN. Please check again later.");
    panelContent.innerHTML="<p>Loading your published monthly activities…</p>";
    const auth=await supabaseClient.auth.getSession();const user=auth.data.session?.user;
    if(!user){renderMessage("Please sign in to view your monthly activities.");return;}
    const typeMap={assignments:"assignment",tests:"test",examinations:"examination","learning-centre":"course"};
    const kind=typeMap[panelId];if(!kind){renderMessage("This activity panel is not configured.");return;}
    const [profile,active]=await Promise.all([
      supabaseClient.from("student_profiles").select("class_level,department").eq("user_id",user.id).maybeSingle(),
      supabaseClient.from("monthly_sessions").select("id,title,starts_on,ends_on,status").eq("status","active").order("starts_on",{ascending:false}).limit(1).maybeSingle()
    ]);
    if(profile.error||!profile.data){renderMessage("Your student class details could not be loaded.");return;}
    if(active.error||!active.data){renderMessage("There is no active monthly session.");return;}
    const selections=await supabaseClient.from("subject_selections").select("subject_offering_id").eq("student_id",user.id).eq("session_id",active.data.id);
    if(selections.error){renderMessage("Your selected subjects could not be loaded.");return;}
    const ids=(selections.data||[]).map(x=>x.subject_offering_id);
    if(ids.length!==8){renderMessage("You must have exactly eight confirmed subject selections before accessing this month's activities.");return;}
    let activitySubjectIds=ids;
    if(kind==="assignment"){
      const assignmentPick=await supabaseClient.rpc("get_or_create_rseen_assignment_subjects",{p_session_id:active.data.id});
      if(assignmentPick.error||!assignmentPick.data?.success){renderMessage(assignmentPick.error?.message||"Your eight selected assignment subjects could not be prepared.");return;}
      activitySubjectIds=assignmentPick.data.subject_offering_ids||[];
    }
    const activities=await supabaseClient.from("academic_activities").select("id,title,instructions,activity_type,max_score,duration_minutes,available_from,due_at,admin_ended_at,subject_offering_id,subject_offerings(subjects(name))").eq("session_id",active.data.id).eq("activity_type",kind).eq("is_published",true).in("subject_offering_id",activitySubjectIds).order("created_at");
    if(activities.error){renderMessage("Activities could not be loaded: "+activities.error.message);return;}
    const [submissions,questionResult]=await Promise.all([
      activities.data?.length?supabaseClient.from("activity_submissions").select("activity_id,status,score,submitted_at").eq("student_id",user.id).in("activity_id",activities.data.map(x=>x.id)):Promise.resolve({data:[],error:null}),
      kind==="course"?Promise.resolve({data:[],error:null}):supabaseClient.rpc("get_student_manual_assessment_questions",{p_session_id:active.data.id,p_activity_type:kind,p_subject_offering_ids:activitySubjectIds})
    ]);
    if(submissions.error){renderMessage("Your submission status could not be loaded: "+submissions.error.message);return;}
    if(questionResult.error){renderMessage("Your approved assessment questions could not be loaded. Please contact the RSEEN administrator. "+questionResult.error.message);return;}
    const submitted=new Map((submissions.data||[]).map(x=>[x.activity_id,x]));
    const questionRows=questionResult.data||[];
    const questionsByOffering=new Map();
    questionRows.forEach(q=>{if(!questionsByOffering.has(q.subject_offering_id))questionsByOffering.set(q.subject_offering_id,[]);questionsByOffering.get(q.subject_offering_id).push(q);});
    const expectedForKind=kind==="examination"?40:kind==="test"?20:kind==="assignment"?2:0;
    const completeActivities=(activities.data||[]).filter(activity=>kind==="course"||(questionsByOffering.get(activity.subject_offering_id)||[]).length===expectedForKind);
    const visibleActivities=Array.from(new Map(completeActivities.map(activity=>[activity.subject_offering_id,activity])).values());    panelContent.innerHTML="";
    const heading=document.createElement("h3");heading.textContent=kind.charAt(0).toUpperCase()+kind.slice(1)+" · "+active.data.title;
    const intro=document.createElement("p");intro.textContent=kind==="assignment"?"Answer both assignment questions and submit before the deadline. RSEEN will automatically calculate your assignment mark using the approved answer key and marking keywords. Each assignment can be submitted once.":"Complete the activity and submit your own response before its deadline. Each activity can be submitted once. Objective questions are marked automatically.";
    panelContent.append(heading,intro);
    if(!visibleActivities.length){const empty=document.createElement("section");empty.className="admin-record-card";const message=document.createElement("p");message.textContent=kind==="course"?"No monthly course activities have been published for your eight selected subjects yet. Your daily course lesson and learning resources are shown below while RSEEN Administration prepares the monthly course activities.":"No complete published "+kind+" activities are available for your selected subjects yet. RSEEN will show an activity only after the administrator has approved the full question set.";empty.append(message);panelContent.append(empty);return;}
    visibleActivities.forEach(activity=>{
      const card=document.createElement("section");card.className="admin-record-card";
      const h=document.createElement("h4");h.textContent=activity.title;
      const subject=document.createElement("p");subject.textContent="Subject: "+(activity.subject_offerings?.subjects?.name||"Selected subject")+" · Maximum marks: "+activity.max_score;
      const instructions=document.createElement("p");instructions.textContent=activity.instructions||"Read the activity carefully and write your response below.";
      card.append(h,subject,instructions);
      const questions=questionsByOffering.get(activity.subject_offering_id)||[];
      const expectedQuestions=kind==="examination"?40:kind==="test"?20:kind==="assignment"?2:0;
      if(questions.length){const questionHeading=document.createElement("strong");questionHeading.textContent="Questions ("+questions.length+")";card.append(questionHeading);}
      if(kind==="examination"||kind==="test"){const duration=document.createElement("p");duration.textContent="Time limit: "+(kind==="examination"?30:12)+" minutes.";card.append(duration);}else if(activity.duration_minutes){const duration=document.createElement("p");duration.textContent="Time limit: "+activity.duration_minutes+" minutes.";card.append(duration);}
      if(activity.due_at){const due=document.createElement("p");due.textContent="Deadline: "+new Date(activity.due_at).toLocaleString();card.append(due);}
      const prior=submitted.get(activity.id);
      if(prior){const state=document.createElement("p");state.textContent="Submission status: "+prior.status+(prior.score!==null?" · Mark: "+prior.score+"/"+activity.max_score:" · Awaiting marking");card.append(state);}
      else if(activity.admin_ended_at){const closed=document.createElement("p");closed.textContent="This assessment has been ended by the administrator.";card.append(closed);}
      else if(expectedQuestions>0&&questions.length!==expectedQuestions){
        const warning=document.createElement("p");warning.className="panel-warning";warning.textContent="This activity is not ready: "+expectedQuestions+" approved questions are required, but "+questions.length+" are available. Please contact the RSEEN administrator.";card.append(warning);
      }else{
        const form=document.createElement("form");form.className="auth-form";
        const timed=kind==="examination"||kind==="test";
        const limitMinutes=kind==="examination"?30:kind==="test"?12:0;
        form.hidden=true;
        if(timed){
          form.classList.add("rseen-secure-assessment");
          const watermark=document.createElement("div");watermark.className="rseen-assessment-watermark";watermark.textContent="RSEEN CONFIDENTIAL ASSESSMENT · "+(userData?.student_code||"AUTHORISED STUDENT");form.append(watermark);
          const blockAction=e=>{e.preventDefault();e.stopPropagation();};
          ["copy","cut","paste","contextmenu","selectstart","dragstart"].forEach(type=>form.addEventListener(type,blockAction,true));
          form.addEventListener("keydown",e=>{
            const key=String(e.key||"").toLowerCase();
            if((e.ctrlKey||e.metaKey)&&["c","x","v","a","s","p","u"].includes(key)){e.preventDefault();e.stopPropagation();}
            if(e.key==="PrintScreen"){e.preventDefault();status.textContent="Screen capture is restricted during this assessment where your device/browser supports the restriction.";}
          },true);
        }
        const answerFields=[];
        const button=document.createElement("button");button.type="submit";button.className="btn btn-primary";button.textContent="Submit";
        let questionCards=[];
        const flaggedQuestions=new Set();
        let questionNavigator=null;
        let currentQuestionIndex=0;
        let renderQuestionStep=()=>{};
        if(questions.length){
          const examToolbar=document.createElement("section");examToolbar.className="rseen-exam-toolbar";
          const examLabel=document.createElement("div");examLabel.className="rseen-exam-toolbar-label";examLabel.textContent=kind==="examination"?"EXAMINATION":"ASSESSMENT";
          const examInstruction=document.createElement("p");examInstruction.textContent="Choose the best answer for each question. You can move between questions and review your answers before submitting.";
          const examProgress=document.createElement("div");examProgress.className="rseen-exam-progress-track";
          const examProgressFill=document.createElement("span");examProgress.append(examProgressFill);
          const examProgressText=document.createElement("strong");examProgressText.className="rseen-exam-progress-text";examProgressText.textContent="0 of "+questions.length+" answered";
          examToolbar.append(examLabel,examInstruction,examProgress,examProgressText);form.append(examToolbar);
          questions.forEach((q,index)=>{
            const group=document.createElement("fieldset");group.className="question-answer-card rseen-question-step";
            const legend=document.createElement("div");legend.className="rseen-question-index";legend.textContent="QUESTION "+(index+1);
            const prompt=document.createElement("div");prompt.className="rseen-question-prompt";prompt.textContent=q.question_text;
            const marks=document.createElement("span");marks.className="rseen-question-marks";marks.textContent=String(q.marks)+" mark"+(Number(q.marks)===1?"":"s");
            const questionMeta=document.createElement("div");questionMeta.className="rseen-question-meta";
            const flagButton=document.createElement("button");flagButton.type="button";flagButton.className="rseen-question-flag";flagButton.textContent="⚑ Flag for review";flagButton.setAttribute("aria-pressed","false");
            flagButton.addEventListener("click",()=>{const flagged=flaggedQuestions.has(index);if(flagged)flaggedQuestions.delete(index);else flaggedQuestions.add(index);flagButton.classList.toggle("is-flagged",!flagged);flagButton.setAttribute("aria-pressed",String(!flagged));flagButton.textContent=flagged?"⚑ Flag for review":"⚑ Flagged for review";if(questionNavigator)renderQuestionStep(currentQuestionIndex);});
            questionMeta.append(legend,marks,flagButton);
            group.append(questionMeta,prompt);
            if(q.question_type==="multiple_choice"&&Array.isArray(q.options)&&q.options.length){
              const optionList=document.createElement("div");optionList.className="rseen-option-list";optionList.setAttribute("role","radiogroup");optionList.setAttribute("aria-label","Answer choices");
              const optionButtons=[];
              q.options.forEach((option,optionIndex)=>{
                const button=document.createElement("button");button.type="button";button.className="question-option rseen-jamb-option";button.setAttribute("role","radio");button.setAttribute("aria-checked","false");
                const optionLabel=option&&typeof option==="object"?(option.label||String.fromCharCode(65+optionIndex)):String.fromCharCode(65+optionIndex);
                const optionText=option&&typeof option==="object"?(option.text??option.value??""):option;
                const optionValue=option&&typeof option==="object"?optionLabel:String(option);
                const letter=document.createElement("span");letter.className="rseen-option-letter";letter.textContent=optionLabel;
                const answerText=document.createElement("span");answerText.className="rseen-option-text";answerText.textContent=String(optionText);
                button.append(letter,answerText);button.setAttribute("aria-label","Option "+optionLabel+": "+String(optionText));button.dataset.answerValue=optionValue;
                button.addEventListener("click",()=>{
                  optionButtons.forEach(item=>{const selected=item===button;item.classList.toggle("is-selected",selected);item.setAttribute("aria-checked",String(selected));});
                  if(questionNavigator)renderQuestionStep(currentQuestionIndex);
                });
                optionButtons.push(button);optionList.append(button);
              });
              answerFields.push({id:q.id,read:()=>optionButtons.find(item=>item.getAttribute("aria-checked")==="true")?.dataset.answerValue||"",write:value=>{optionButtons.forEach(item=>{const selected=item.dataset.answerValue===String(value);item.classList.toggle("is-selected",selected);item.setAttribute("aria-checked",String(selected));});}});
              group.append(optionList);
            }else{
              const answer=document.createElement("textarea");answer.required=false;answer.rows=q.question_type==="essay"?5:2;answer.maxLength=12000;answer.placeholder="Type your answer here…";group.append(answer);
              answerFields.push({id:q.id,read:()=>answer.value.trim(),write:value=>{answer.value=value||"";}});
            }
            group.hidden=true;form.append(group);questionCards.push(group);
          });
          const navigator=document.createElement("section");navigator.className="rseen-question-navigation";
          const progress=document.createElement("p");progress.className="rseen-question-progress";
          const controls=document.createElement("div");controls.className="rseen-question-controls";
          const previous=document.createElement("button");previous.type="button";previous.className="btn btn-secondary";previous.textContent="Previous";
          const next=document.createElement("button");next.type="button";next.className="btn btn-primary";next.textContent="Next";
          const navigatorTitle=document.createElement("strong");navigatorTitle.className="rseen-navigator-title";navigatorTitle.textContent="QUESTION NAVIGATOR";
          const navigatorHint=document.createElement("p");navigatorHint.className="rseen-navigator-hint";navigatorHint.textContent="Tap a number to move to that question.";
          const numberGrid=document.createElement("div");numberGrid.className="rseen-question-number-grid";
          const numberButtons=questionCards.map((_,index)=>{const b=document.createElement("button");b.type="button";b.className="rseen-question-number";b.textContent=String(index+1);b.setAttribute("aria-label","Go to question "+(index+1));b.addEventListener("click",()=>renderQuestionStep(index));numberGrid.append(b);return b;});
          const navLegend=document.createElement("div");navLegend.className="rseen-nav-legend";navLegend.innerHTML='<span><i class="is-answered"></i> Answered</span><span><i class="is-current"></i> Current</span><span><i></i> Not answered</span>';
          renderQuestionStep=function(index){
            currentQuestionIndex=Math.max(0,Math.min(questionCards.length-1,index));
            questionCards.forEach((item,i)=>{
              const active=i===currentQuestionIndex;
              item.hidden=!active;
              item.style.display=active?"block":"none";
              item.setAttribute("aria-hidden",String(!active));
            });
            const answeredCount=answerFields.filter(field=>field.read()).length;
            progress.textContent="Question "+(currentQuestionIndex+1)+" of "+questionCards.length+" · "+answeredCount+" answered";
            examProgressText.textContent=answeredCount+" of "+questionCards.length+" answered";
            examProgressFill.style.width=(answeredCount/questionCards.length*100)+"%";
            previous.disabled=currentQuestionIndex===0;next.disabled=currentQuestionIndex===questionCards.length-1;
            numberButtons.forEach((b,i)=>{b.classList.toggle("is-current",i===currentQuestionIndex);b.classList.toggle("is-answered",!!answerFields[i]?.read());b.classList.toggle("is-flagged",flaggedQuestions.has(i));});
            const activeCard=questionCards[currentQuestionIndex];
            if(activeCard)activeCard.scrollIntoView({behavior:"smooth",block:"nearest"});
          }
          previous.addEventListener("click",()=>renderQuestionStep(currentQuestionIndex-1));
          next.addEventListener("click",()=>renderQuestionStep(currentQuestionIndex+1));
          controls.append(previous,button,next);navigator.append(navigatorTitle,navigatorHint,numberGrid,navLegend,progress);questionNavigator=navigator;form.append(controls,navigator);
          const reviewPanel=document.createElement("section");reviewPanel.className="rseen-attempt-review";reviewPanel.hidden=true;
          const reviewHeading=document.createElement("h3");reviewHeading.textContent="Review your answers";
          const reviewIntro=document.createElement("p");reviewIntro.textContent="Check unanswered and flagged questions before you submit. You can return to any question.";
          const reviewSummary=document.createElement("div");reviewSummary.className="rseen-review-summary";
          const reviewList=document.createElement("div");reviewList.className="rseen-review-list";
          const returnButton=document.createElement("button");returnButton.type="button";returnButton.className="btn btn-secondary";returnButton.textContent="Return to questions";
          const confirmSubmit=document.createElement("button");confirmSubmit.type="button";confirmSubmit.className="btn btn-primary";confirmSubmit.textContent="Submit final answers";
          returnButton.addEventListener("click",()=>{reviewPanel.hidden=true;reviewPanel.style.display="none";questionNavigator.hidden=false;questionNavigator.style.display="block";renderQuestionStep(currentQuestionIndex);});
          const updateConfirmSubmitLabel=()=>{const unanswered=answerFields.filter(field=>!String(field.read()||"").trim()).length;confirmSubmit.textContent=unanswered?"Submit with "+unanswered+" unanswered":"Submit final answers";};updateConfirmSubmitLabel();confirmSubmit.addEventListener("click",()=>{updateConfirmSubmitLabel();submitAssessment("manual",true);});
          reviewPanel.append(reviewHeading,reviewIntro,reviewSummary,reviewList,returnButton,confirmSubmit);form.append(reviewPanel);
          const showAttemptReview=()=>{
            questionCards.forEach(item=>{item.hidden=true;item.style.display="none";});questionNavigator.hidden=true;questionNavigator.style.display="none";reviewPanel.hidden=false;reviewPanel.style.display="block";
            const answered=answerFields.filter(field=>String(field.read()||"").trim()).length;
            const flagged=flaggedQuestions.size;const unanswered=answerFields.length-answered;
            reviewSummary.textContent=answered+" answered · "+unanswered+" unanswered · "+flagged+" flagged for review. You may submit now; unanswered questions will receive no marks.";confirmSubmit.textContent=unanswered?"Submit with "+unanswered+" unanswered":"Submit final answers";
            reviewList.innerHTML="";
            answerFields.forEach((field,index)=>{const row=document.createElement("button");row.type="button";row.className="rseen-review-row";const label=document.createElement("strong");label.textContent="Question "+(index+1);const state=document.createElement("span");state.textContent=String(field.read()||"").trim()?(flaggedQuestions.has(index)?"Answered · Flagged":"Answered"):(flaggedQuestions.has(index)?"Unanswered · Flagged":"Not answered");row.append(label,state);row.addEventListener("click",()=>{reviewPanel.hidden=true;questionNavigator.hidden=false;renderQuestionStep(index);});reviewList.append(row);});
          };
          form.addEventListener("input",()=>{if(questionNavigator)renderQuestionStep(currentQuestionIndex);});
        }else{
          const answer=document.createElement("textarea");answer.required=kind!=="assignment";answer.rows=5;answer.maxLength=20000;answer.placeholder=kind==="assignment"?"Type your assignment answer here (or submit blank if you cannot answer).":"Type your completed course work here…";form.append(answer);answerFields.push({id:"course",read:()=>answer.value.trim(),write:value=>{answer.value=value||"";}});
        }
        if(!questions.length){button.textContent="Submit activity";form.append(button);}
        const status=document.createElement("p");status.setAttribute("role","status");form.append(status);
        if(questionCards.length)renderQuestionStep(0);
        const buildResponse=()=>{
          const answers={};answerFields.forEach(field=>{answers[field.id]=field.read();});
          const readable=answerFields.map((field,index)=>({index,value:field.read()})).filter(item=>item.value).map(item=>"Q"+(item.index+1)+": "+item.value).join("\n\n");
          return "RSEEN-ANSWERS-V1:"+JSON.stringify({answers,text:readable,flagged:Array.from(flaggedQuestions)});
        };
        let autosaveHandle=null,saveInProgress=false,lastSaved="",assessmentTimerHandle=null,attemptExpiresAt=null,stopFocusTracking=()=>{};
        const saveDraft=async()=>{
          const response=buildResponse();
          // Persist locally first, before attempting the network request.
          await saveRseenLocalDraft(activity.id,response);
          if(saveInProgress)return false;
          if(response===lastSaved){await deleteRseenLocalDraft(activity.id);return true;}
          saveInProgress=true;
          try{
            const saved=await supabaseClient.rpc("save_rseen_activity_draft",{p_activity_id:activity.id,p_response_text:response});
            if(saved.error)throw saved.error;
            lastSaved=response;
            await deleteRseenLocalDraft(activity.id);
            if(activeAssessmentInProgress)status.textContent="Answers saved securely on this device and synced to RSEEN.";
            return true;
          }catch(error){
            if(!/Time has expired|already been submitted/i.test(error?.message||""))status.textContent="Connection interrupted. Your answers are protected on this device and will sync when you reconnect.";
            return false;
          }finally{saveInProgress=false;}
        };
        form.addEventListener("input",()=>{if(!form.hidden)saveDraft();});
        async function startAttempt(){
          const begun=await supabaseClient.rpc("begin_rseen_activity",{p_activity_id:activity.id});
          if(begun.error)throw begun.error;
          if(begun.data?.status==="submitted")return {submitted:true};
          const expiresAt=new Date(begun.data.expires_at).getTime();
          if(begun.data?.status==="expired"||Date.now()>=expiresAt)return {expired:true};
          const draft=await supabaseClient.rpc("get_rseen_activity_draft",{p_activity_id:activity.id});
          const localDraft=await getRseenLocalDraft(activity.id);
          if((!draft.error&&draft.data?.response_draft)||localDraft?.response){
            // A local copy exists only when a recent network save did not complete;
            // prefer it so the latest device input is not lost.
            const stored=localDraft?.response || draft.data.response_draft;
            if(stored.startsWith("RSEEN-ANSWERS-V1:")){
              try{const payload=JSON.parse(stored.slice("RSEEN-ANSWERS-V1:".length));answerFields.forEach(field=>field.write(payload.answers?.[field.id]||""));flaggedQuestions.clear();(payload.flagged||[]).forEach(index=>{if(Number.isInteger(index)&&index>=0&&index<answerFields.length)flaggedQuestions.add(index);});questionCards.forEach((group,index)=>{const flag=group.querySelector(".rseen-question-flag");if(flag){const active=flaggedQuestions.has(index);flag.classList.toggle("is-flagged",active);flag.setAttribute("aria-pressed",String(active));flag.textContent=active?"⚑ Flagged for review":"⚑ Flag for review";}});}
              catch(error){status.textContent="Saved answers could not be restored. Please contact support.";}
            }else{
              const lines=stored.split(/\\n\\n/);
              lines.forEach((line,index)=>{const match=line.match(/^Q([0-9]+):\s*([\s\S]*)$/);const fieldIndex=match?Number(match[1])-1:-1;if(match&&answerFields[fieldIndex])answerFields[fieldIndex].write(match[2]);});
            }
            lastSaved=stored;
          }
          return {expiresAt};
        }
        let assessmentSubmissionInProgress=false,focusOverlay=null,focusHistoryPushed=false,adminEndPollHandle=null,focusHeaderTimer=null;
        const closeFocusMode=()=>{
          activeAssessmentInProgress=false;
          if(focusOverlay){focusOverlay.remove();focusOverlay=null;}focusHeaderTimer=null;
          document.body.classList.remove("rseen-assessment-focus-active");
          if(document.fullscreenElement&&document.exitFullscreen)document.exitFullscreen().catch(()=>{});
          if(focusHistoryPushed){focusHistoryPushed=false;try{history.replaceState(null,"",location.pathname+location.search+location.hash);}catch(error){}}
        };
        const enterFocusMode=()=>{
          if(focusOverlay)return;
          focusOverlay=document.createElement("main");focusOverlay.id="rseen-assessment-focus-mode";focusOverlay.className="rseen-assessment-focus-mode";
          const top=document.createElement("header");top.className="rseen-focus-header";
          const brand=document.createElement("strong");brand.textContent="RSEEN · SECURE "+kind.toUpperCase();
          const warning=document.createElement("span");warning.className="rseen-focus-warning";warning.textContent="Stay on this page · Leaving submits your saved answers.";
          focusHeaderTimer=document.createElement("div");focusHeaderTimer.className="rseen-focus-timer-slot";
          top.append(brand,warning,focusHeaderTimer);focusOverlay.append(top,card);
          document.body.append(focusOverlay);document.body.classList.add("rseen-assessment-focus-active");
          try{history.pushState({rseenAssessment:true},"","#rseen-assessment");focusHistoryPushed=true;}catch(error){}
          if(!document.fullscreenElement){const request=document.documentElement.requestFullscreen?.();if(request&&typeof request.catch==="function")request.catch(()=>{});}
        };
        const submitAssessment=async(reason="manual",allowEmpty=false)=>{
          if(assessmentSubmissionInProgress)return;
          if(!allowEmpty){
            const missing=answerFields.find(field=>!String(field.read()||"").trim());
            if(missing){status.textContent="Please answer every question before submitting.";return;}
          }
          assessmentSubmissionInProgress=true;button.disabled=true;
          status.textContent=reason==="manual"?"Submitting your work…":"Leaving the assessment. Submitting your saved answers…";
          if(autosaveHandle){clearInterval(autosaveHandle);autosaveHandle=null;}
          if(assessmentTimerHandle){clearInterval(assessmentTimerHandle);assessmentTimerHandle=null;}
          if(adminEndPollHandle){clearInterval(adminEndPollHandle);adminEndPollHandle=null;}
          stopFocusTracking();
          const response=buildResponse();
          const hasAnyAnswer=answerFields.some(field=>String(field.read()||"").trim().length>0);
          const blankAssignment=kind==="assignment"&&!hasAnyAnswer;
          const timedOut=reason==="time-expired"||(attemptExpiresAt!==null&&Date.now()>=attemptExpiresAt);
          try{
            // Submit the current on-screen answers directly. Draft syncing is best-effort
            // and must never block the final submission request on a slow mobile connection.
            // The submission RPC persists the complete answer payload atomically.
            const saved=await supabaseClient.rpc("student_submit_rseen_activity",{p_activity_id:activity.id,p_response_text:(timedOut||blankAssignment)?"":response});
            if(saved.error)throw saved.error;
            await deleteRseenLocalDraft(activity.id);
            closeFocusMode();
            status.textContent=saved.data?.auto_marked?"Submitted and automatically marked. Score: "+saved.data.score+"/"+activity.max_score:saved.data?.already_submitted?"This activity was already submitted successfully. Your submission has been confirmed.":"Your answers have been submitted successfully.";
            await renderStudentAiContentPanel(panelId);
          }catch(error){
            await saveRseenLocalDraft(activity.id,response);
            const submitError=String(error?.message||"Unknown submission error");
            const networkFailure=!navigator.onLine||/network|fetch|timeout|temporar|502|503|504|failed to send/i.test(submitError);
            status.textContent=networkFailure
              ?"Connection interrupted. Your latest answers are protected on this device. Reconnect and tap Submit again."
              :"Submission could not be completed: "+submitError;
            assessmentSubmissionInProgress=false;button.disabled=false;
            if(reason!=="manual"&&networkFailure)setTimeout(()=>submitAssessment(reason,true),3000);
          }
        };
        form.onsubmit=async event=>{event.preventDefault();if(questionCards.length){showAttemptReview();}else{await submitAssessment("manual",kind==="assignment");}};
        if(timed){
          const startButton=document.createElement("button");startButton.type="button";startButton.className="btn btn-primary";
          startButton.textContent=kind==="examination"?"Start 30-minute examination":"Start 12-minute test";
          const timer=document.createElement("p");timer.className="assessment-countdown";timer.setAttribute("role","timer");
          startButton.addEventListener("click",async()=>{
            startButton.disabled=true;startButton.textContent="Starting securely…";
            // Request native browser fullscreen directly inside the tap gesture.
            // The fixed full-screen RSEEN overlay remains the fallback when denied.
            const fullscreenRequest=document.documentElement.requestFullscreen?.();
            if(fullscreenRequest&&typeof fullscreenRequest.catch==="function")fullscreenRequest.catch(()=>{});
            try{
              const attempt=await startAttempt();
              if(attempt.submitted){timer.textContent="This activity has already been submitted.";return;}
              if(attempt.expired){timer.textContent="Time is up. This activity is closed.";return;}
              const expiresAt=attempt.expiresAt;
              attemptExpiresAt=expiresAt;
              activeAssessmentInProgress=true;enterFocusMode();
              startButton.remove();form.hidden=false;(focusHeaderTimer||card).append(timer);
              const logHidden=()=>{if(document.hidden){supabaseClient.rpc("record_rseen_assessment_event",{p_activity_id:activity.id,p_event_type:"assessment_tab_hidden"});submitAssessment("left-page",true);}};
              const logBlur=()=>supabaseClient.rpc("record_rseen_assessment_event",{p_activity_id:activity.id,p_event_type:"assessment_window_blur"});
              const logExit=()=>{if(activeAssessmentInProgress&&!assessmentSubmissionInProgress)submitAssessment("page-exit",true);};
              const logPop=()=>{if(activeAssessmentInProgress){submitAssessment("browser-back",true);}};
              const logFullscreenExit=()=>{if(activeAssessmentInProgress&&!document.fullscreenElement)submitAssessment("fullscreen-exit",true);};
              const retryWhenOnline=()=>{if(activeAssessmentInProgress&&!assessmentSubmissionInProgress)saveDraft();};
              document.addEventListener("visibilitychange",logHidden);window.addEventListener("blur",logBlur);window.addEventListener("pagehide",logExit);window.addEventListener("popstate",logPop);document.addEventListener("fullscreenchange",logFullscreenExit);window.addEventListener("online",retryWhenOnline);
              stopFocusTracking=()=>{document.removeEventListener("visibilitychange",logHidden);window.removeEventListener("blur",logBlur);window.removeEventListener("pagehide",logExit);window.removeEventListener("popstate",logPop);document.removeEventListener("fullscreenchange",logFullscreenExit);window.removeEventListener("online",retryWhenOnline);};
              autosaveHandle=setInterval(saveDraft,2000);
              adminEndPollHandle=setInterval(async()=>{
                if(assessmentSubmissionInProgress)return;
                const ended=await supabaseClient.from("rseen_activity_attempts").select("ended_by_admin").eq("activity_id",activity.id).eq("student_id",user.id).maybeSingle();
                if(ended.data?.ended_by_admin){
                  clearInterval(adminEndPollHandle);adminEndPollHandle=null;
                  status.textContent="The administrator has ended this assessment. Submitting your saved answers…";
                  await submitAssessment("admin-ended",true);
                }
              },2000);
              const tick=()=>{
                const remaining=Math.max(0,Math.ceil((expiresAt-Date.now())/1000));
                const mm=Math.floor(remaining/60),ss=remaining%60;
                timer.textContent="Time remaining: "+String(mm).padStart(2,"0")+":"+String(ss).padStart(2,"0");
                if(remaining<=0){
                  clearInterval(assessmentTimerHandle);if(autosaveHandle)clearInterval(autosaveHandle);stopFocusTracking();
                  form.querySelectorAll("input,textarea,button").forEach(el=>el.disabled=true);
                  timer.textContent="Time is up. Submitting your saved answers…";
                  submitAssessment("time-expired",true);
                }
              };
              tick();assessmentTimerHandle=setInterval(tick,1000);
            }catch(error){timer.textContent="Could not start: "+error.message;startButton.disabled=false;startButton.textContent="Try again";}
          });
          card.append(startButton);
        }else{
          const startButton=document.createElement("button");startButton.type="button";startButton.className="btn btn-primary";startButton.textContent="Open activity";
          startButton.addEventListener("click",async()=>{
            startButton.disabled=true;startButton.textContent="Opening securely…";
            try{
              const attempt=await startAttempt();
              if(attempt.submitted){status.textContent="This activity has already been submitted.";return;}
              if(attempt.expired){status.textContent="The activity deadline has passed.";return;}
              startButton.remove();form.hidden=false;autosaveHandle=setInterval(saveDraft,5000);
              status.textContent="Your work is saved automatically as you go.";
            }catch(error){status.textContent="Could not open: "+error.message;startButton.disabled=false;startButton.textContent="Try again";}
          });
          card.append(startButton);
        }
        card.append(form);
      }
      panelContent.append(card);
    });
  }

  function safeText(value) { return value == null ? "" : String(value); }



  async function renderStudentLeadershipPanel(){
    panelContent.innerHTML="";
    const intro=document.createElement("p");
    intro.textContent="Your voice matters. Discover leadership opportunities, submit an application, meet approved candidates, cast a confidential vote and follow verified election outcomes.";
    panelContent.append(intro);
    const homeSummary=document.createElement("section");homeSummary.className="leadership-admin-card";
    const homeHeading=document.createElement("h3");homeHeading.textContent="Welcome to RSEEN Elections";homeSummary.append(homeHeading);
    const homeCopy=document.createElement("p");homeCopy.textContent="Participate fairly and respectfully. Applications are reviewed by the RSEEN administrator; only approved candidates appear in campaigns. Voting is confidential and each position allows one final vote.";homeSummary.append(homeCopy);
    const homeMetrics=document.createElement("div");homeMetrics.style.display="grid";homeMetrics.style.gridTemplateColumns="repeat(auto-fit,minmax(130px,1fr))";homeMetrics.style.gap="10px";homeSummary.append(homeMetrics);
    const [electionCount,candidateCount]=await Promise.all([
      supabaseClient.from("rseen_elections").select("id",{count:"exact",head:true}).neq("status","draft"),
      supabaseClient.from("rseen_election_candidates").select("id",{count:"exact",head:true})
    ]);
    [["Published elections",electionCount.count],["Approved candidates",candidateCount.count]].forEach(([label,value])=>{const tile=document.createElement("div");tile.style.cssText="padding:12px;border:1px solid var(--border-color,#ddd);border-radius:12px";const strong=document.createElement("strong");strong.style.display="block";strong.style.fontSize="1.4rem";strong.textContent=value==null?"—":String(value);const small=document.createElement("span");small.textContent=label;tile.append(strong,small);homeMetrics.append(tile);});
    const homeNotice=document.createElement("p");homeNotice.textContent="Remember: never share your login or ask another student to vote on your behalf. Report pressure, inducements or suspicious election activity to RSEEN support.";homeSummary.append(homeNotice);
    const tabs=document.createElement("div");tabs.className="leadership-tabs";tabs.style.display="flex";tabs.style.flexWrap="wrap";tabs.style.gap="8px";tabs.style.margin="12px 0";
    const body=document.createElement("div");panelContent.append(tabs,body);
    const sections=[
      ["home","Election Home"],["apply","Leadership Applications"],["campaigns","Campaign Centre"],["vote","Election Centre"],["calendar","Election Calendar"],["council","Student Council"],["feedback","Results, Feedback & Certificates"]
    ];
    const show=async key=>{
      body.innerHTML="";
      tabs.querySelectorAll("button").forEach(b=>{b.classList.toggle("btn-primary",b.dataset.key===key);b.classList.toggle("btn-secondary",b.dataset.key!==key);});
      if(key==="home"){body.append(homeSummary);const quick=document.createElement("p");quick.textContent="Use the sections above to apply for a position, explore approved candidates, vote during the official voting window, or review published election information.";body.append(quick);return;}
      if(key==="vote"){await renderStudentElectionsPanel(body);return;}
      if(key==="apply"){
        const h=document.createElement("h3");h.textContent="Apply to serve RSEEN";body.append(h);
        const elections=await supabaseClient.from("rseen_elections").select("id,title,election_year,starts_at,ends_at,status").in("status",["scheduled","open"]).order("election_year",{ascending:false});
        if(elections.error){body.textContent="Could not load nomination opportunities: "+elections.error.message;return;}
        const now=new Date();const openElections=(elections.data||[]).filter(e=>new Date(e.starts_at)>now);
        const session=await supabaseClient.auth.getUser();const uid=session.data?.user?.id;
        const [profile,student]=await Promise.all([
          supabaseClient.from("profiles").select("full_name").eq("id",uid).maybeSingle(),
          supabaseClient.from("student_profiles").select("class_level,school_name").eq("user_id",uid).maybeSingle()
        ]);
        const mine=await supabaseClient.from("rseen_leadership_applications").select("id,election_id,position_id,status,admin_note,created_at").eq("student_id",uid).order("created_at",{ascending:false});
        const mineByElection=new Map((mine.data||[]).map(a=>[a.election_id,a]));
        if(!openElections.length){const p=document.createElement("p");p.textContent="There are no open nomination opportunities right now. The admin will publish the next election schedule here.";body.append(p);}
        openElections.forEach(async election=>{
          const card=document.createElement("section");card.className="leadership-admin-card";
          const title=document.createElement("h4");title.textContent=election.title+" · "+election.election_year;card.append(title);
          const existing=mineByElection.get(election.id);
          if(existing){const p=document.createElement("p");p.textContent="Your application status: "+existing.status.toUpperCase()+(existing.admin_note?" · Admin note: "+existing.admin_note:"");card.append(p);body.append(card);return;}
          const pos=await supabaseClient.from("rseen_election_positions").select("id,position_title").eq("election_id",election.id).order("display_order");
          if(pos.error){const p=document.createElement("p");p.textContent="Positions could not be loaded.";card.append(p);body.append(card);return;}
          const form=document.createElement("form");form.className="leadership-admin-form";
          const make=(label,type,required=false)=>{const wrap=document.createElement("label");wrap.className="leadership-form-field";wrap.textContent=label;const input=document.createElement("input");input.type=type;input.required=required;wrap.append(input);form.append(wrap);return input;};
          const area=(label,required=false)=>{const wrap=document.createElement("label");wrap.className="leadership-form-field";wrap.textContent=label;const input=document.createElement("textarea");input.rows=3;input.required=required;wrap.append(input);form.append(wrap);return input;};
          const positionWrap=document.createElement("label");positionWrap.className="leadership-form-field";positionWrap.textContent="Choose one position";const select=document.createElement("select");select.required=true;select.innerHTML='<option value="">Select a position</option>';(pos.data||[]).forEach(p=>{const o=document.createElement("option");o.value=p.id;o.textContent=p.position_title;select.append(o);});positionWrap.append(select);form.append(positionWrap);
          const name=make("Full name","text",true);name.value=profile.data?.full_name||"";
          const level=make("Class / level","text",true);level.value=student.data?.class_level||"";
          const school=make("School (optional)","text");school.value=student.data?.school_name||"";
          const quals=make("Qualifications or experience","text");
          const slogan=make("Campaign slogan","text");
          const photo=make("Portrait photo URL (optional)","url");
          const bio=area("Short biography",true);const manifesto=area("Manifesto — what you plan to do for students",true);
          const note=document.createElement("small");note.textContent="One application per student for each election. Your application must be approved by the RSEEN administrator before you become an official candidate.";form.append(note);
          const submit=document.createElement("button");submit.type="submit";submit.className="btn btn-primary";submit.textContent="Submit application";form.append(submit);
          form.onsubmit=async ev=>{ev.preventDefault();if(!select.value)return;submit.disabled=true;const result=await supabaseClient.from("rseen_leadership_applications").insert({election_id:election.id,student_id:uid,position_id:select.value,full_name:name.value.trim(),class_level:level.value.trim(),school_name:school.value.trim()||null,qualifications:quals.value.trim()||null,campaign_slogan:slogan.value.trim()||null,photo_url:photo.value.trim()||null,biography:bio.value.trim(),manifesto:manifesto.value.trim()});if(result.error){const msg=document.createElement("p");msg.textContent="Application not submitted: "+result.error.message;form.append(msg);submit.disabled=false;}else{const msg=document.createElement("p");msg.textContent="Application submitted. You can track its status here.";form.replaceWith(msg);}};
          card.append(form);body.append(card);
        });
        if(mine.error){const p=document.createElement("p");p.textContent="Your application history could not be loaded: "+mine.error.message;body.append(p);}
        return;
      }
      if(key==="campaigns"){
        const h=document.createElement("h3");h.textContent="Campaign Centre";body.append(h);
        const es=await supabaseClient.from("rseen_elections").select("id,title,election_year,status").neq("status","draft").order("election_year",{ascending:false});
        let campaignCount=0;
        for(const e of es.data||[]){
          const p=await supabaseClient.from("rseen_election_positions").select("id,position_title").eq("election_id",e.id).order("display_order");
          for(const position of p.data||[]){
            const cs=await supabaseClient.from("rseen_election_candidates").select("full_name,class_level,qualifications,biography,manifesto,photo_url,campaign_poster_url,campaign_video_url,campaign_slogan").eq("position_id",position.id).order("full_name");
            for(const c of cs.data||[]){
              campaignCount++;
              const card=document.createElement("section");card.className="leadership-admin-card";
              const head=document.createElement("h4");head.textContent=e.title+" · "+position.position_title;
              const name=document.createElement("h3");name.textContent=c.full_name;card.append(head);
              if(c.photo_url){const img=document.createElement("img");img.src=c.photo_url;img.alt=c.full_name;img.style.width="100px";img.style.borderRadius="14px";card.append(img);}
              card.append(name);const meta=document.createElement("p");meta.textContent=[c.class_level,c.qualifications].filter(Boolean).join(" · ");
              const slogan=document.createElement("strong");slogan.textContent=c.campaign_slogan||"";
              const bio=document.createElement("p");bio.textContent=c.biography||"";
              const man=document.createElement("p");man.textContent="Manifesto: "+(c.manifesto||"Not supplied");card.append(meta,slogan,bio,man);
              if(c.campaign_poster_url){const img=document.createElement("img");img.src=c.campaign_poster_url;img.alt="Campaign poster";img.style.maxWidth="100%";card.append(img);}
              if(c.campaign_video_url){const v=document.createElement("video");v.src=c.campaign_video_url;v.controls=true;v.style.maxWidth="100%";card.append(v);}
              body.append(card);
            }
          }
        }
        if(!campaignCount){const p=document.createElement("p");p.textContent="Approved candidate campaign profiles will appear here.";body.append(p);}return;
      }
      if(key==="calendar"){
        const h=document.createElement("h3");h.textContent="Election Calendar";body.append(h);
        const es=await supabaseClient.from("rseen_elections").select("title,election_year,starts_at,ends_at,status,description").neq("status","draft").order("election_year",{ascending:false});
        (es.data||[]).forEach(e=>{const card=document.createElement("section");card.className="leadership-admin-card";const t=document.createElement("h4");t.textContent=e.title+" · "+e.election_year;const d=document.createElement("p");d.textContent="Voting: "+new Date(e.starts_at).toLocaleString()+" to "+new Date(e.ends_at).toLocaleString();const st=document.createElement("p");st.textContent="Status: "+e.status.toUpperCase();card.append(t,d,st);if(e.description){const x=document.createElement("p");x.textContent=e.description;card.append(x);}body.append(card);});
        if(!es.data?.length)body.textContent="No election dates have been published yet.";return;
      }
      if(key==="council"){
        const h=document.createElement("h3");h.textContent="RSEEN Student Council";body.append(h);
        const es=await supabaseClient.from("rseen_elections").select("id,title,election_year,status").eq("status","closed").order("election_year",{ascending:false});
        for(const e of es.data||[]){const results=await supabaseClient.rpc("get_rseen_election_results",{p_election_id:e.id});(results.data||[]).forEach(pos=>{const ranked=[...(pos.candidates||[])].sort((a,b)=>Number(b.votes||0)-Number(a.votes||0));const top=ranked[0];const tied=top&&ranked.filter(c=>Number(c.votes||0)===Number(top.votes||0)).length>1;const card=document.createElement("section");card.className="leadership-admin-card";const t=document.createElement("h4");t.textContent=pos.position_title;const p=document.createElement("p");p.textContent=!top||Number(top.votes||0)===0?"No elected officer recorded":tied?"Result awaiting administrator tie resolution":top.full_name+" · "+e.election_year+" · "+top.votes+" vote(s)";card.append(t,p);body.append(card);});}
        if(!es.data?.length)body.textContent="The elected Student Council will appear here after an election is closed and results are published.";
        const cert=document.createElement("p");cert.textContent="Leadership service certificates: eligible elected officers can request or receive a certificate after their term is verified and completed by the administrator.";body.append(cert);return;
      }
      if(key==="feedback"){
        const h=document.createElement("h3");h.textContent="Leadership Feedback";body.append(h);
        const form=document.createElement("form");form.className="leadership-admin-form";const label=document.createElement("label");label.className="leadership-form-field";label.textContent="Your feedback or concern";const area=document.createElement("textarea");area.rows=4;area.required=true;area.minLength=10;area.maxLength=2000;label.append(area);form.append(label);
        const anonWrap=document.createElement("label");const anon=document.createElement("input");anon.type="checkbox";anonWrap.append(anon,document.createTextNode(" Submit anonymously to other students"));form.append(anonWrap);
        const submit=document.createElement("button");submit.type="submit";submit.className="btn btn-primary";submit.textContent="Send feedback";form.append(submit);form.onsubmit=async ev=>{ev.preventDefault();const user=await supabaseClient.auth.getUser();submit.disabled=true;const saved=await supabaseClient.from("rseen_leadership_feedback").insert({student_id:user.data.user.id,feedback:area.value.trim(),is_anonymous:anon.checked});const msg=document.createElement("p");msg.textContent=saved.error?"Feedback could not be sent: "+saved.error.message:"Thank you. Your feedback has been sent to the RSEEN admin team.";form.append(msg);submit.disabled=false;if(!saved.error)area.value="";};body.append(form);
        const user=await supabaseClient.auth.getUser();const mine=await supabaseClient.from("rseen_leadership_feedback").select("feedback,status,created_at").eq("student_id",user.data.user.id).order("created_at",{ascending:false}).limit(10);(mine.data||[]).forEach(f=>{const p=document.createElement("p");p.textContent=new Date(f.created_at).toLocaleDateString()+" · "+f.status.toUpperCase()+" · "+f.feedback;body.append(p);});
        const certTitle=document.createElement("h3");certTitle.textContent="Leadership Service Certificates";const certInfo=document.createElement("p");certInfo.textContent="Students who are elected and complete their approved term may receive an official RSEEN Leadership Service Certificate after the administrator verifies their service. Certificates will be issued from the admin dashboard.";body.append(certTitle,certInfo);return;
      }
    };
    sections.forEach(([key,label],index)=>{const b=document.createElement("button");b.type="button";b.className="btn "+(index===0?"btn-primary":"btn-secondary");b.dataset.key=key;b.textContent=label;b.onclick=()=>show(key);tabs.append(b);});
    await show("home");
  }

  async function renderStudentElectionsPanel(target=panelContent){
    target.innerHTML="";
    const intro=document.createElement("p");intro.textContent="RSEEN holds leadership elections once every year. Review each candidate's profile and manifesto, then cast one secret, final vote for each position. You cannot change a vote after confirmation.";target.append(intro);
    const status=document.createElement("p");status.setAttribute("role","status");target.append(status);
    const list=document.createElement("div");target.append(list);list.textContent="Loading elections…";
    const response=await supabaseClient.from("rseen_elections").select("id,title,description,election_year,starts_at,ends_at,status").neq("status","draft").order("election_year",{ascending:false});
    if(response.error){list.textContent="Elections could not be loaded: "+response.error.message;return;}
    list.innerHTML="";
    if(!response.data?.length){list.textContent="No annual election has been published yet. Check again later.";return;}
    for(const election of response.data){
      const myVoteState=await supabaseClient.rpc("get_rseen_my_election_votes",{p_election_id:election.id});
      const myVotedPositions=myVoteState.data||[];
      const card=document.createElement("section");card.className="leadership-admin-card";
      const heading=document.createElement("h3");heading.textContent=election.title+" ("+election.election_year+")";
      const desc=document.createElement("p");desc.textContent=election.description||"Annual RSEEN leadership election.";
      const dates=document.createElement("p");dates.textContent=new Date(election.starts_at).toLocaleString()+" – "+new Date(election.ends_at).toLocaleString()+" · "+election.status.toUpperCase();
      card.append(heading,desc,dates);
      const positions=await supabaseClient.from("rseen_election_positions").select("id,position_title,display_order").eq("election_id",election.id).order("display_order");
      if(positions.error){const p=document.createElement("p");p.textContent="Positions could not be loaded.";card.append(p);list.append(card);continue;}
      if(election.status==="closed"){
        const results=await supabaseClient.rpc("get_rseen_election_results",{p_election_id:election.id});
        if(results.error){const p=document.createElement("p");p.textContent=results.error.message;card.append(p);}
        else (results.data||[]).forEach(item=>{const section=document.createElement("section");const h=document.createElement("h4");h.textContent=item.position_title;section.append(h);(item.candidates||[]).forEach((candidate,index)=>{const p=document.createElement("p");p.textContent=(index===0?"🏆 ":"")+candidate.full_name+" — "+candidate.votes+" vote(s)";section.append(p);});card.append(section);});
      } else {
        for(const position of positions.data||[]){
          const section=document.createElement("section");section.className="leadership-admin-card";
          const h=document.createElement("h4");h.textContent=position.position_title;section.append(h);
          const candidates=await supabaseClient.from("rseen_election_candidates").select("id,full_name,biography,manifesto,photo_url,campaign_poster_url,campaign_video_url,campaign_slogan,qualifications,class_level").eq("position_id",position.id).order("full_name");
          if(candidates.error){const p=document.createElement("p");p.textContent="Candidates unavailable.";section.append(p);}
          else if(!candidates.data?.length){const p=document.createElement("p");p.textContent="Candidates will be announced by the election administrator.";section.append(p);}
          else {
            const hasVoted=myVotedPositions.includes(position.id);
            (candidates.data||[]).forEach(candidate=>{
              const candidateCard=document.createElement("div");candidateCard.className="leadership-admin-card";
              if(candidate.photo_url){const img=document.createElement("img");img.src=candidate.photo_url;img.alt=candidate.full_name;img.loading="lazy";img.style.width="116px";img.style.height="116px";img.style.objectFit="cover";img.style.borderRadius="16px";candidateCard.append(img);}
              const name=document.createElement("h3");name.textContent=candidate.full_name;
              const meta=document.createElement("p");meta.textContent=[candidate.class_level,candidate.qualifications].filter(Boolean).join(" · ");
              const slogan=document.createElement("h4");slogan.textContent=candidate.campaign_slogan||"";
              const bio=document.createElement("p");bio.textContent=candidate.biography||"";
              const manifesto=document.createElement("p");manifesto.textContent=candidate.manifesto||"";
              candidateCard.append(name,meta,slogan,bio,manifesto);
              if(candidate.campaign_poster_url){const poster=document.createElement("img");poster.src=candidate.campaign_poster_url;poster.alt="Campaign poster for "+candidate.full_name;poster.loading="lazy";poster.style.width="100%";poster.style.maxWidth="420px";poster.style.borderRadius="14px";candidateCard.append(poster);}
              if(candidate.campaign_video_url){const video=document.createElement("video");video.src=candidate.campaign_video_url;video.controls=true;video.preload="metadata";video.playsInline=true;video.style.width="100%";video.style.maxWidth="520px";video.style.borderRadius="14px";candidateCard.append(video);}
              if(election.status==="open"&&new Date(election.starts_at)<=new Date()&&new Date(election.ends_at)>new Date()){
                const vote=document.createElement("button");vote.type="button";vote.className="btn btn-primary";vote.textContent=hasVoted?"Vote already submitted":"Vote for "+candidate.full_name;vote.disabled=hasVoted;
                vote.onclick=async()=>{if(!window.confirm("Confirm your secret vote for "+candidate.full_name+" for "+position.position_title+"? You cannot change it later."))return;vote.disabled=true;const cast=await supabaseClient.rpc("cast_rseen_election_vote",{p_election_id:election.id,p_position_id:position.id,p_candidate_id:candidate.id});if(cast.error){status.textContent=cast.error.message;vote.disabled=false;}else{status.textContent="Your vote has been recorded.";await renderStudentElectionsPanel(target);}};
                candidateCard.append(vote);
              } else if(hasVoted){const p=document.createElement("p");p.textContent="You have voted for this position.";candidateCard.append(p);}
              section.append(candidateCard);
            });
          }
          card.append(section);
        }
      }
      list.append(card);
    }
  }

  async function renderElectionAdminPanel(){
    panelContent.innerHTML="";
    const intro=document.createElement("p");intro.textContent="Create one election each calendar year. Add candidates under each position, publish the election, then open voting only during the scheduled window. Votes are secret and locked after submission.";panelContent.append(intro);
    const status=document.createElement("p");status.setAttribute("role","status");status.setAttribute("aria-live","polite");panelContent.append(status);
    const overview=document.createElement("section");overview.className="leadership-admin-card";
    const overviewTitle=document.createElement("h3");overviewTitle.textContent="Election overview";overview.append(overviewTitle);
    const metrics=document.createElement("div");metrics.style.display="grid";metrics.style.gridTemplateColumns="repeat(auto-fit,minmax(135px,1fr))";metrics.style.gap="10px";overview.append(metrics);panelContent.append(overview);
    const refreshMetrics=async()=>{
      const [all,active,candidates,pending]=await Promise.all([
        supabaseClient.from("rseen_elections").select("id",{count:"exact",head:true}),
        supabaseClient.from("rseen_elections").select("id",{count:"exact",head:true}).in("status",["scheduled","open"]),
        supabaseClient.from("rseen_election_candidates").select("id",{count:"exact",head:true}),
        supabaseClient.from("rseen_leadership_applications").select("id",{count:"exact",head:true}).eq("status","pending")
      ]);
      metrics.innerHTML="";
      [["Total elections",all.count],["Upcoming / active",active.count],["Candidates",candidates.count],["Pending applications",pending.count]].forEach(([label,value])=>{
        const tile=document.createElement("div");tile.style.cssText="padding:14px;border:1px solid var(--border-color,#ddd);border-radius:12px";
        const number=document.createElement("strong");number.style.cssText="display:block;font-size:1.5rem";number.textContent=value==null?"—":String(value);
        const caption=document.createElement("span");caption.textContent=label;tile.append(number,caption);metrics.append(tile);
      });
    };
    const form=document.createElement("form");form.className="leadership-admin-form";
    const field=(label,type,name,value="")=>{const wrap=document.createElement("label");wrap.className="leadership-form-field";wrap.textContent=label;const input=document.createElement("input");input.type=type;input.name=name;input.value=value;input.required=true;wrap.append(input);form.append(wrap);return input;};
    const title=field("Election title","text","title","RSEEN Annual Leadership Election");
    const year=field("Election year","number","year",String(new Date().getFullYear()));year.min="2026";year.max="2100";
    const start=field("Voting opens","datetime-local","start");
    const end=field("Voting closes","datetime-local","end");
    const descriptionWrap=document.createElement("label");descriptionWrap.className="leadership-form-field";descriptionWrap.textContent="Election description";const description=document.createElement("textarea");description.rows=3;descriptionWrap.append(description);form.append(descriptionWrap);
    const create=document.createElement("button");create.type="submit";create.className="btn btn-primary";create.textContent="Save election setup";form.append(create);panelContent.append(form);
    const list=document.createElement("div");panelContent.append(list);

    const reviewWrap=document.createElement("section");reviewWrap.className="leadership-admin-card";
    const reviewTitle=document.createElement("h3");reviewTitle.textContent="Student Leadership Applications & Feedback";reviewWrap.append(reviewTitle);
    const reviewTabs=document.createElement("div");reviewTabs.style.display="flex";reviewTabs.style.flexWrap="wrap";reviewTabs.style.gap="8px";
    const applicationsArea=document.createElement("div");reviewWrap.append(reviewTabs,applicationsArea);panelContent.insertBefore(reviewWrap,form);
    const loadApplications=async()=>{
      applicationsArea.innerHTML="Loading student applications…";
      const res=await supabaseClient.from("rseen_leadership_applications").select("*").order("created_at",{ascending:false});
      applicationsArea.innerHTML="";
      if(res.error){applicationsArea.textContent="Could not load applications: "+res.error.message;return;}
      if(!res.data?.length){applicationsArea.textContent="No student applications have been submitted yet.";return;}
      for(const a of res.data){
        const card=document.createElement("section");card.className="leadership-admin-card";
        const h=document.createElement("h4");h.textContent=a.full_name+" · "+a.status.toUpperCase();const role=document.createElement("p");role.textContent="Requested position: "+a.position_id;
        const meta=document.createElement("p");meta.textContent=[a.class_level,a.school_name,a.qualifications].filter(Boolean).join(" · ");
        const bio=document.createElement("p");bio.textContent="Biography: "+a.biography;
        const manifesto=document.createElement("p");manifesto.textContent="Manifesto: "+a.manifesto;
        card.append(h,role,meta,bio,manifesto);
        if(a.photo_url){const img=document.createElement("img");img.src=a.photo_url;img.alt=a.full_name;img.style.width="90px";img.style.borderRadius="12px";card.append(img);}
        const [election,position,profile]=await Promise.all([
          supabaseClient.from("rseen_elections").select("id,title,status").eq("id",a.election_id).maybeSingle(),
          supabaseClient.from("rseen_election_positions").select("position_title").eq("id",a.position_id).maybeSingle(),
          supabaseClient.from("profiles").select("full_name").eq("id",a.student_id).maybeSingle()
        ]);
        role.textContent="Requested position: "+(position.data?.position_title||"Position")+" · "+(election.data?.title||"Election");
        const student=document.createElement("p");student.textContent="Applicant account: "+(profile.data?.full_name||"Student")+" · "+a.student_id;card.append(student);
        if(a.status==="pending"&&election.data?.status!=="closed"&&election.data?.status!=="cancelled"){
          const note=document.createElement("textarea");note.rows=2;note.placeholder="Optional note to student";card.append(note);
          const approve=document.createElement("button");approve.type="button";approve.className="btn btn-primary";approve.textContent="Approve & add as candidate";
          approve.onclick=async()=>{
            if(!window.confirm("Approve "+a.full_name+" for "+(position.data?.position_title||"this position")+" and publish their candidate profile?"))return;
            approve.disabled=true;
            const inserted=await supabaseClient.from("rseen_election_candidates").insert({election_id:a.election_id,position_id:a.position_id,full_name:a.full_name,class_level:a.class_level,qualifications:a.qualifications,campaign_slogan:a.campaign_slogan,biography:a.biography,manifesto:a.manifesto,photo_url:a.photo_url}).select("id").single();
            if(inserted.error){status.textContent="Candidate approval failed: "+inserted.error.message;approve.disabled=false;return;}
            const upd=await supabaseClient.from("rseen_leadership_applications").update({status:"approved",candidate_id:inserted.data.id,admin_note:note.value.trim()||null,reviewed_by:(await supabaseClient.auth.getUser()).data.user.id,reviewed_at:new Date().toISOString(),updated_at:new Date().toISOString()}).eq("id",a.id).eq("status","pending");
            if(upd.error){status.textContent="Candidate was created, but application status could not be updated: "+upd.error.message;approve.disabled=false;return;}
            status.textContent="Application approved and candidate added.";await loadApplications();
          };
          const reject=document.createElement("button");reject.type="button";reject.className="btn btn-secondary";reject.textContent="Reject application";
          reject.onclick=async()=>{if(!window.confirm("Reject this leadership application?"))return;reject.disabled=true;const u=await supabaseClient.from("rseen_leadership_applications").update({status:"rejected",admin_note:note.value.trim()||null,reviewed_by:(await supabaseClient.auth.getUser()).data.user.id,reviewed_at:new Date().toISOString(),updated_at:new Date().toISOString()}).eq("id",a.id).eq("status","pending");status.textContent=u.error?"Could not reject application: "+u.error.message:"Application rejected.";await loadApplications();};
          card.append(approve,reject);
        }else if(a.admin_note){const n=document.createElement("p");n.textContent="Admin note: "+a.admin_note;card.append(n);}
        applicationsArea.append(card);
      }
    };
    const loadFeedback=async()=>{
      applicationsArea.innerHTML="Loading student feedback…";
      const res=await supabaseClient.from("rseen_leadership_feedback").select("*").order("created_at",{ascending:false});
      applicationsArea.innerHTML="";
      if(res.error){applicationsArea.textContent="Could not load feedback: "+res.error.message;return;}
      if(!res.data?.length){applicationsArea.textContent="No leadership feedback has been received.";return;}
      res.data.forEach(f=>{const card=document.createElement("section");card.className="leadership-admin-card";const p=document.createElement("p");p.textContent=(f.is_anonymous?"Anonymous student":f.student_id)+" · "+new Date(f.created_at).toLocaleString()+" · "+f.status.toUpperCase();const msg=document.createElement("p");msg.textContent=f.feedback;const sel=document.createElement("select");["new","reviewed","resolved"].forEach(v=>{const o=document.createElement("option");o.value=v;o.textContent=v.toUpperCase();o.selected=v===f.status;sel.append(o);});sel.onchange=async()=>{const u=await supabaseClient.from("rseen_leadership_feedback").update({status:sel.value}).eq("id",f.id);status.textContent=u.error?"Could not update feedback status: "+u.error.message:"Feedback status updated.";};card.append(p,msg,sel);applicationsArea.append(card);});
    };
    const tab=(label,fn,primary)=>{const b=document.createElement("button");b.type="button";b.className="btn "+(primary?"btn-primary":"btn-secondary");b.textContent=label;b.onclick=fn;reviewTabs.append(b);};
    tab("Applications",loadApplications,true);tab("Feedback inbox",loadFeedback,false);
    const load=async()=>{
      // Reconcile the scheduled voting window whenever the admin opens or refreshes this panel.
      const now=new Date();
      const scheduled=await supabaseClient.from("rseen_elections").select("id,starts_at,ends_at").eq("status","scheduled");
      for(const item of scheduled.data||[]){
        if(new Date(item.ends_at)<=now) await supabaseClient.from("rseen_elections").update({status:"closed",updated_at:now.toISOString()}).eq("id",item.id).eq("status","scheduled");
        else if(new Date(item.starts_at)<=now) await supabaseClient.from("rseen_elections").update({status:"open",updated_at:now.toISOString()}).eq("id",item.id).eq("status","scheduled");
      }
      const opened=await supabaseClient.from("rseen_elections").select("id,ends_at").eq("status","open");
      for(const item of opened.data||[]) if(new Date(item.ends_at)<=now) await supabaseClient.from("rseen_elections").update({status:"closed",updated_at:now.toISOString()}).eq("id",item.id).eq("status","open");
      const res=await supabaseClient.from("rseen_elections").select("*").order("election_year",{ascending:false});
      if(res.error){list.textContent="Could not load elections: "+res.error.message;return;}
      list.innerHTML="";
      for(const election of res.data||[]){
        const card=document.createElement("section");card.className="leadership-admin-card";
        const h=document.createElement("h3");h.textContent=election.title+" · "+election.election_year+" · "+election.status.toUpperCase();card.append(h);
        const dates=document.createElement("p");dates.textContent=new Date(election.starts_at).toLocaleString()+" – "+new Date(election.ends_at).toLocaleString();card.append(dates);
        const positions=await supabaseClient.from("rseen_election_positions").select("*").eq("election_id",election.id).order("display_order");
        for(const pos of positions.data||[]){
          const ph=document.createElement("h4");ph.textContent=pos.position_title;card.append(ph);
          const candidates=await supabaseClient.from("rseen_election_candidates").select("*").eq("position_id",pos.id).order("full_name");
          (candidates.data||[]).forEach(c=>{
            const candidateAdmin=document.createElement("div");candidateAdmin.className="leadership-admin-card";
            const p=document.createElement("strong");p.textContent=c.full_name;candidateAdmin.append(p);
            const detail=document.createElement("p");detail.textContent=[c.class_level,c.qualifications,c.campaign_slogan].filter(Boolean).join(" · ");candidateAdmin.append(detail);
            if(c.photo_url){const img=document.createElement("img");img.src=c.photo_url;img.alt=c.full_name+" portrait";img.loading="lazy";img.style.width="76px";img.style.height="76px";img.style.objectFit="cover";img.style.borderRadius="12px";candidateAdmin.append(img);}
            const bio=document.createElement("p");bio.textContent=c.biography||"";candidateAdmin.append(bio);
            const manifesto=document.createElement("p");manifesto.textContent="Manifesto: "+(c.manifesto||"Not supplied");candidateAdmin.append(manifesto);
            if(c.campaign_poster_url){const poster=document.createElement("a");poster.href=c.campaign_poster_url;poster.target="_blank";poster.rel="noopener";poster.textContent="View campaign poster";candidateAdmin.append(poster);}
            if(c.campaign_video_url){const video=document.createElement("a");video.href=c.campaign_video_url;video.target="_blank";video.rel="noopener";video.textContent="View campaign video";candidateAdmin.append(video);}
            if(election.status!=="closed"&&election.status!=="cancelled"){const remove=document.createElement("button");remove.type="button";remove.className="btn btn-secondary";remove.textContent="Remove candidate";remove.onclick=async()=>{if(!window.confirm("Remove "+c.full_name+" from this election?"))return;const del=await supabaseClient.from("rseen_election_candidates").delete().eq("id",c.id);status.textContent=del.error?"Could not remove candidate: "+del.error.message:"Candidate removed.";if(!del.error)await load();};candidateAdmin.append(remove);}
            card.append(candidateAdmin);
          });
          if(election.status!=="closed"&&election.status!=="cancelled"){
            const add=document.createElement("button");add.type="button";add.className="btn btn-secondary";add.textContent="Add candidate to "+pos.position_title;
            add.onclick=()=>{
              const editor=document.createElement("form");editor.className="leadership-admin-form";
              const heading=document.createElement("h4");heading.textContent="Candidate registration · "+pos.position_title;editor.append(heading);
              const makeInput=(label,type,required=false)=>{const wrap=document.createElement("label");wrap.className="leadership-form-field";wrap.textContent=label;const input=document.createElement("input");input.type=type;input.required=required;wrap.append(input);editor.append(wrap);return input;};
              const makeArea=(label,required=false)=>{const wrap=document.createElement("label");wrap.className="leadership-form-field";wrap.textContent=label;const input=document.createElement("textarea");input.rows=3;input.required=required;wrap.append(input);editor.append(wrap);return input;};
              const nameInput=makeInput("Candidate full name","text",true);
              const classInput=makeInput("Class / level (optional)","text");
              const qualification=makeInput("Qualifications or experience (optional)","text");
              const slogan=makeInput("Campaign slogan (optional)","text");
              const biography=makeArea("Short biography",true);
              const manifesto=makeArea("Manifesto — plans and promises for students",true);
              const portrait=makeInput("Candidate portrait photograph","file");portrait.accept="image/*";
              const poster=makeInput("Campaign poster / banner (optional)","file");poster.accept="image/*";
              const video=makeInput("Campaign video (optional)","file");video.accept="video/mp4,video/webm,video/quicktime";
              const help=document.createElement("small");help.textContent="Images up to 8 MB; campaign video up to 30 MB. Use clear, authorised media.";editor.append(help);
              const save=document.createElement("button");save.type="submit";save.className="btn btn-primary";save.textContent="Save candidate";editor.append(save);
              const cancel=document.createElement("button");cancel.type="button";cancel.className="btn btn-secondary";cancel.textContent="Cancel";cancel.onclick=()=>editor.remove();editor.append(cancel);
              card.insertBefore(editor,add.nextSibling);
              editor.onsubmit=async ev=>{
                ev.preventDefault();if(!nameInput.value.trim())return;
                const files=[portrait.files[0],poster.files[0],video.files[0]].filter(Boolean);
                if(portrait.files[0]&&(!portrait.files[0].type.startsWith("image/")||portrait.files[0].size>8*1024*1024)){status.textContent="Portrait must be an image no larger than 8 MB.";return;}
                if(poster.files[0]&&(!poster.files[0].type.startsWith("image/")||poster.files[0].size>8*1024*1024)){status.textContent="Campaign poster must be an image no larger than 8 MB.";return;}
                if(video.files[0]&&(!video.files[0].type.startsWith("video/")||video.files[0].size>30*1024*1024)){status.textContent="Campaign video must be a video no larger than 30 MB.";return;}
                save.disabled=true;save.textContent="Uploading media…";
                try{
                  const upload=async(file,label)=>{if(!file)return null;const ext=(file.name.split(".").pop()||"bin").toLowerCase().replace(/[^a-z0-9]/g,"");const path="elections/"+election.id+"/"+pos.id+"/"+crypto.randomUUID()+"-"+label+"."+ext;const result=await supabaseClient.storage.from("rseen-leadership").upload(path,file,{upsert:false,contentType:file.type});if(result.error)throw result.error;return supabaseClient.storage.from("rseen-leadership").getPublicUrl(result.data.path).data.publicUrl;};
                  const [photo_url,campaign_poster_url,campaign_video_url]=await Promise.all([upload(portrait.files[0],"portrait"),upload(poster.files[0],"poster"),upload(video.files[0],"campaign-video")]);
                  const saved=await supabaseClient.from("rseen_election_candidates").insert({election_id:election.id,position_id:pos.id,full_name:nameInput.value.trim(),class_level:classInput.value.trim()||null,qualifications:qualification.value.trim()||null,campaign_slogan:slogan.value.trim()||null,biography:biography.value.trim(),manifesto:manifesto.value.trim(),photo_url,campaign_poster_url,campaign_video_url});
                  if(saved.error)throw saved.error;
                  status.textContent="Candidate profile and campaign media saved.";editor.remove();await load();
                }catch(error){status.textContent="Candidate could not be saved: "+(error.message||"Please try again.");save.disabled=false;save.textContent="Save candidate";}
              };
            };card.append(add);
          }
        }
        if(election.status==="draft"){
          const publish=document.createElement("button");publish.type="button";publish.className="btn btn-primary";publish.textContent="Publish election";
          publish.onclick=async()=>{if(!positions.data?.length){status.textContent="Add election positions before publishing.";return;}if(!window.confirm("Publish this election schedule? Students will be able to view the election and submit applications."))return;publish.disabled=true;const upd=await supabaseClient.from("rseen_elections").update({status:"scheduled",updated_at:new Date().toISOString()}).eq("id",election.id).eq("status","draft");status.textContent=upd.error?"Could not publish election: "+upd.error.message:"Election published successfully. You can continue managing candidates, applications and election settings.";await load();};
          const setup=document.createElement("p");setup.textContent="Setup is saved as a draft. You can add candidates directly or review student applications before publishing.";card.append(setup,publish);
        }
        if(election.status==="scheduled"){
          const editHint=document.createElement("p");editHint.textContent="Election setup is saved. You can continue adding or removing candidates and reviewing applications until voting begins.";card.append(editHint);
        }
        if(election.status==="scheduled"&&new Date(election.starts_at)<=new Date()&&new Date(election.ends_at)>new Date()){
          const open=document.createElement("button");open.type="button";open.className="btn btn-primary";open.textContent="Open voting";open.onclick=async()=>{const upd=await supabaseClient.from("rseen_elections").update({status:"open",updated_at:new Date().toISOString()}).eq("id",election.id);status.textContent=upd.error?upd.error.message:"Voting is now open.";await load();};card.append(open);
        }
        if(election.status==="open"){
          const close=document.createElement("button");close.type="button";close.className="btn btn-primary";close.textContent="Close election & publish results";close.onclick=async()=>{if(!window.confirm("Close this election now? Students will no longer be able to vote."))return;const upd=await supabaseClient.from("rseen_elections").update({status:"closed",updated_at:new Date().toISOString()}).eq("id",election.id);status.textContent=upd.error?upd.error.message:"Election closed. Results are now visible.";await load();};card.append(close);
        }
        if(election.status==="closed"){
          const results=await supabaseClient.rpc("get_rseen_election_results",{p_election_id:election.id});
          (results.data||[]).forEach(item=>{const p=document.createElement("p");p.textContent=item.position_title+": "+(item.candidates||[]).map(c=>c.full_name+" ("+c.votes+")").join(", ");card.append(p);});
        }
        list.append(card);
      }
    };
    form.onsubmit=async e=>{
      e.preventDefault();
      const starts_at=new Date(start.value),ends_at=new Date(end.value);
      if(!title.value.trim()){status.textContent="Enter an election title.";title.focus();return;}
      if(!start.value||!end.value||Number.isNaN(starts_at.getTime())||Number.isNaN(ends_at.getTime())||!(ends_at>starts_at)){status.textContent="Choose valid opening and closing dates. The closing date must be after the opening date.";return;}
      if(Number(year.value)!==starts_at.getFullYear()){status.textContent="The election year must match the opening date.";return;}
      const session=await supabaseClient.auth.getUser();
      if(session.error||!session.data?.user){status.textContent="Your admin session has expired. Sign in again before creating an election.";return;}
      create.disabled=true;create.textContent="Saving election setup…";
      const inserted=await supabaseClient.from("rseen_elections").insert({title:title.value.trim(),description:description.value.trim(),election_year:Number(year.value),starts_at:starts_at.toISOString(),ends_at:ends_at.toISOString(),status:"draft",created_by:session.data.user.id,updated_at:new Date().toISOString()}).select("id").single();
      if(inserted.error){status.textContent="Election could not be saved: "+inserted.error.message;create.disabled=false;create.textContent="Save election setup";return;}
      const defaults=["Student President","Vice President","Administrative Secretary","Financial Secretary","Public Relations Officer"];
      const positionRows=defaults.map((position_title,index)=>({election_id:inserted.data.id,position_title,display_order:index}));
      const positionsSaved=await supabaseClient.from("rseen_election_positions").insert(positionRows);
      if(positionsSaved.error){
        await supabaseClient.from("rseen_elections").delete().eq("id",inserted.data.id);
        status.textContent="Election setup could not be completed because its positions could not be created: "+positionsSaved.error.message+". Please try again.";
        create.disabled=false;create.textContent="Save election setup";return;
      }
      status.textContent="Election setup saved successfully with five leadership positions. The draft is now available below: add candidates, review student applications, manage campaign profiles, then publish when ready.";
      form.reset();year.value=String(new Date().getFullYear());title.value="RSEEN Annual Leadership Election";
      create.disabled=false;create.textContent="Save election setup";await load();await refreshMetrics();
    };
    await load();
    await refreshMetrics();
    await loadApplications();
  }

  async function renderLeadershipCouncil() {
    const root = document.getElementById("leadership-public-content");
    if (!root) return;
    root.innerHTML = '<p class="leadership-loading">Loading the RSEEN Leadership Council…</p>';
    const result = await supabaseClient.from("leadership_profiles")
      .select("id,full_name,position_title,biography,education_background,vision,responsibilities,student_message,achievements,photo_url,second_photo_url,intro_video_url,lesson_video_url,social_links,appointed_on,display_order,is_featured,profile_category")
      .eq("profile_category", "leader").eq("is_published", true).order("is_featured", {ascending:false}).order("display_order").order("full_name");
    root.innerHTML = "";
    if (result.error) {
      const note=document.createElement("p");note.className="leadership-loading";note.textContent="Leadership profiles are being prepared. Please check again soon.";root.append(note);return;
    }
    const leaders=result.data||[];
    if (!leaders.length) {
      const empty=document.createElement("div");empty.className="leadership-empty";
      const icon=document.createElement("span");icon.textContent="♛";
      const title=document.createElement("h3");title.textContent="Meet the RSEEN Leadership Team";
      const message=document.createElement("p");message.textContent="Official leadership profiles will appear here when they are published by the administrator.";
      empty.append(icon,title,message);root.append(empty);return;
    }
    const featured=leaders.filter(x=>x.is_featured);
    const others=leaders.filter(x=>!x.is_featured);
    const makeCard=(leader,isFeatured)=>{
      const card=document.createElement("article");card.className="leadership-card"+(isFeatured?" leadership-card-featured":"");
      const portrait=document.createElement("div");portrait.className="leadership-card-portrait";
      const photos=[leader.photo_url,leader.second_photo_url].filter(Boolean);if(photos.length){if(photos.length>1)portrait.classList.add("has-two-photos");photos.forEach((url,index)=>{const img=document.createElement("img");img.src=url;img.alt="Portrait "+(index+1)+" of "+leader.full_name;img.loading="lazy";portrait.append(img);});}else{const fallback=document.createElement("span");fallback.className="leadership-photo-placeholder";fallback.textContent="♙";portrait.append(fallback);}
      if(isFeatured){const ribbon=document.createElement("span");ribbon.className="leadership-featured-ribbon";ribbon.textContent=/founder/i.test(leader.position_title||"")?"FOUNDER":"FEATURED LEADER";portrait.append(ribbon);}
      const body=document.createElement("div");body.className="leadership-card-body";
      const name=document.createElement("h3");name.textContent=leader.full_name;
      const role=document.createElement("p");role.className="leadership-card-role";role.textContent=leader.position_title;
      const bio=document.createElement("p");bio.className="leadership-card-bio";bio.textContent=leader.biography||"A dedicated member of the RSEEN leadership team.";
      const button=document.createElement("button");button.type="button";button.className="leadership-view-btn";button.textContent="View full profile →";
      button.onclick=()=>openLeadershipProfile(leader);
      const reactionBar=document.createElement("div");reactionBar.className="leadership-reaction-bar";
      const reactionCounts=document.createElement("span");reactionCounts.textContent="Loading student feedback…";
      reactionBar.append(reactionCounts);
      (async()=>{
        const like=document.createElement("button");like.type="button";like.className="btn btn-secondary";like.textContent="👍 Like";
        const dislike=document.createElement("button");dislike.type="button";dislike.className="btn btn-secondary";dislike.textContent="👎 Dislike";
        const paintCounts=(data)=>{const d=data||{};reactionCounts.textContent="👍 "+Number(d.likes||0)+" likes · 👎 "+Number(d.dislikes||0)+" dislikes";like.textContent=d.my_reaction==="like"?"✓ Liked":"👍 Like";dislike.textContent=d.my_reaction==="dislike"?"✓ Disliked":"👎 Dislike";};
        const auth=await supabaseClient.auth.getUser();const user=auth.data?.user;
        if(!user){reactionCounts.textContent="Sign in with your student account to like or dislike this leader.";body.append(reactionBar);return;}
        const summary=await supabaseClient.rpc("get_rseen_leadership_reaction_summary",{p_leader_id:leader.id});
        if(summary.error){reactionCounts.textContent="Student feedback is temporarily unavailable. Please try again.";body.append(reactionBar);return;}
        paintCounts(summary.data);
        const send=async(choice)=>{
          like.disabled=true;dislike.disabled=true;reactionCounts.textContent="Saving your feedback…";
          try{
            const saved=await supabaseClient.rpc("set_rseen_leadership_reaction",{p_leader_id:leader.id,p_reaction:choice});
            if(saved.error){reactionCounts.textContent=saved.error.message||"Your feedback could not be saved. Please try again.";}
            else{paintCounts(saved.data);}
          }catch(error){reactionCounts.textContent="Connection problem. Please try again.";}
          finally{like.disabled=false;dislike.disabled=false;}
        };
        like.onclick=()=>send("like");dislike.onclick=()=>send("dislike");
        reactionBar.append(like,dislike);body.append(reactionBar);
      })().catch(error=>{reactionCounts.textContent="Student feedback could not be loaded. Please refresh and try again.";if(!reactionBar.isConnected)body.append(reactionBar);});
      body.append(name,role,bio,button);card.append(portrait,body);return card;
    };
    if(featured.length){
      const featureWrap=document.createElement("div");featureWrap.className="leadership-featured-wrap";
      featured.forEach(leader=>featureWrap.append(makeCard(leader,true)));root.append(featureWrap);
    }
    if(others.length){
      const grid=document.createElement("div");grid.className="leadership-card-grid";
      others.forEach(leader=>grid.append(makeCard(leader,false)));root.append(grid);
    }
  }

  async function renderStudentExcosPanel(){
    panelContent.innerHTML="";
    const hero=document.createElement("section");hero.className="excos-panel-hero";
    const eyebrow=document.createElement("span");eyebrow.textContent="STUDENT VOICE • SERVICE • RESPONSIBILITY";
    const title=document.createElement("h3");title.textContent="Meet the RSEEN EXCOS";
    const copy=document.createElement("p");copy.textContent="Meet the student executives representing the RSEEN student community. Explore their roles, responsibilities and messages.";
    hero.append(eyebrow,title,copy);panelContent.append(hero);
    const tools=document.createElement("div");tools.className="excos-panel-tools";
    const search=document.createElement("input");search.type="search";search.className="rseen-universal-list-search";search.placeholder="Search EXCOS by full name or position";search.setAttribute("aria-label","Search EXCOS by full name or position");
    const count=document.createElement("span");count.className="excos-count";count.textContent="Loading executive profiles…";tools.append(search,count);panelContent.append(tools);
    const grid=document.createElement("div");grid.className="excos-profile-grid";panelContent.append(grid);
    const result=await supabaseClient.from("leadership_profiles").select("id,full_name,position_title,biography,education_background,vision,responsibilities,student_message,achievements,photo_url,second_photo_url,intro_video_url,lesson_video_url,social_links,appointed_on,display_order,is_featured,profile_category").eq("profile_category","excos").eq("is_published",true).order("is_featured",{ascending:false}).order("display_order").order("full_name");
    if(result.error){count.textContent="EXCOS profiles are temporarily unavailable.";const note=document.createElement("p");note.textContent="Please refresh this panel or contact RSEEN support if the problem continues.";grid.append(note);return;}
    const people=result.data||[];
    const empty=document.createElement("div");empty.className="excos-empty-state";
    const symbol=document.createElement("span");symbol.textContent="♙";const heading=document.createElement("h3");heading.textContent="No EXCOS profiles published yet";const message=document.createElement("p");message.textContent="The student executive profiles will appear here when the administrator adds and publishes them.";empty.append(symbol,heading,message);
    const paint=()=>{
      const term=search.value.trim().toLocaleLowerCase();grid.innerHTML="";
      const filtered=people.filter(person=>(person.full_name+" "+person.position_title+" "+(person.biography||"")).toLocaleLowerCase().includes(term));
      count.textContent=filtered.length+" of "+people.length+" executive profile"+(people.length===1?"":"s");
      if(!filtered.length){const noMatch=document.createElement("p");noMatch.className="excos-empty-state";noMatch.textContent=people.length?"No EXCOS match that search. Try another name or position.":"No EXCOS profiles have been published yet.";grid.append(noMatch);return;}
      filtered.forEach(person=>{
        const card=document.createElement("article");card.className="excos-profile-card";
        const portrait=document.createElement("div");portrait.className="excos-profile-photo";
        if(person.photo_url){const img=document.createElement("img");img.src=person.photo_url;img.alt="Photo of "+person.full_name;img.loading="lazy";img.onerror=()=>{img.remove();portrait.textContent="♙";};portrait.append(img);}else{portrait.textContent="♙";}
        const body=document.createElement("div");body.className="excos-profile-body";
        const badge=document.createElement("span");badge.className="excos-role-badge";badge.textContent="RSEEN STUDENT EXECUTIVE";
        const name=document.createElement("h3");name.textContent=person.full_name;
        const role=document.createElement("p");role.className="excos-profile-role";role.textContent=person.position_title;
        const bio=document.createElement("p");bio.className="excos-profile-bio";bio.textContent=person.biography||"A student executive serving the RSEEN community.";
        const view=document.createElement("button");view.type="button";view.className="leadership-view-btn";view.textContent="View full profile →";view.addEventListener("click",()=>openLeadershipProfile(person));
        body.append(badge,name,role,bio,view);card.append(portrait,body);grid.append(card);
      });
    };
    search.addEventListener("input",paint);paint();
  }

  function openLeadershipProfile(leader) {
    const existing=document.getElementById("leadership-profile-dialog");if(existing)existing.remove();
    const overlay=document.createElement("div");overlay.id="leadership-profile-dialog";overlay.className="leadership-dialog-backdrop";
    const dialog=document.createElement("section");dialog.className="leadership-dialog";dialog.setAttribute("role","dialog");dialog.setAttribute("aria-modal","true");dialog.setAttribute("aria-label",leader.full_name+" profile");
    const close=document.createElement("button");close.type="button";close.className="leadership-dialog-close";close.textContent="×";close.setAttribute("aria-label","Close profile");close.onclick=()=>overlay.remove();
    const hero=document.createElement("div");hero.className="leadership-dialog-hero";
    const photos=[leader.photo_url,leader.second_photo_url].filter(Boolean);const photoGroup=document.createElement("div");photoGroup.className="leadership-dialog-photos"+(photos.length>1?" has-two-photos":"");photos.forEach((url,index)=>{const img=document.createElement("img");img.src=url;img.alt="Portrait "+(index+1)+" of "+leader.full_name;photoGroup.append(img);});if(photos.length)hero.append(photoGroup);
    const identity=document.createElement("div");identity.className="leadership-dialog-identity";
    const name=document.createElement("h2");name.textContent=leader.full_name;
    const role=document.createElement("p");role.textContent=leader.position_title;identity.append(name,role);hero.append(identity);
    dialog.append(close,hero);
    const fields=[["Biography",leader.biography],["Education & Background",leader.education_background],["Vision & Leadership Philosophy",leader.vision],["Responsibilities",leader.responsibilities],["Message to RSEEN Students",leader.student_message],["Achievements & Contributions",leader.achievements]];
    const content=document.createElement("div");content.className="leadership-dialog-content";
    fields.forEach(([label,value])=>{if(!value)return;const section=document.createElement("section");const h=document.createElement("h3");h.textContent=label;const p=document.createElement("p");p.textContent=value;section.append(h,p);content.append(section);});
    if(leader.appointed_on){const p=document.createElement("p");p.className="leadership-appointed";p.textContent="Appointed: "+new Date(leader.appointed_on+"T00:00:00").toLocaleDateString();content.append(p);}
    const videoUrl=leader.intro_video_url||leader.lesson_video_url;if(videoUrl){const section=document.createElement("section");const h=document.createElement("h3");h.textContent="Leadership video";const video=document.createElement("video");video.controls=true;video.preload="metadata";video.src=videoUrl;video.className="leadership-profile-video";section.append(h,video);content.append(section);}
    const links=leader.social_links||{};Object.entries(links).forEach(([label,url])=>{if(typeof url!=="string"||!/^https?:\/\//i.test(url))return;const a=document.createElement("a");a.href=url;a.target="_blank";a.rel="noopener noreferrer";a.textContent=label;content.append(a);});
    dialog.append(content);overlay.append(dialog);overlay.addEventListener("click",e=>{if(e.target===overlay)overlay.remove();});document.body.append(overlay);close.focus();
  }

  async function renderFounderIdPanel(){
    panelContent.innerHTML="";
    const heading=document.createElement("h3");heading.textContent="Official RSEEN Founder Identity Card";
    const intro=document.createElement("p");intro.textContent="Generate the official golden Founder ID for the currently signed-in and authorised RSEEN administrator. Its QR code opens the public RSEEN identity verification page.";
    const preview=document.createElement("img");preview.alt="RSEEN Founder golden identity card preview";preview.style.cssText="display:block;width:100%;max-width:850px;height:auto;margin:16px auto;border-radius:18px;box-shadow:0 12px 34px rgba(99,72,12,.22)";
    const generate=document.createElement("button");generate.type="button";generate.className="btn btn-primary";generate.textContent="Generate Founder Golden ID";
    const status=document.createElement("p");status.setAttribute("role","status");status.setAttribute("aria-live","polite");
    generate.onclick=async()=>{
      generate.disabled=true;status.textContent="Verifying administrator identity and preparing your Founder ID…";
      try{
        const auth=await supabaseClient.auth.getUser();if(!auth.data?.user)throw new Error("Please sign in with the approved founder administrator account.");
        const issued=await supabaseClient.rpc("generate_rseen_founder_identity");if(issued.error)throw issued.error;
        const data={...issued.data,avatar_url:(await supabaseClient.from("profiles").select("avatar_url").eq("id",auth.data.user.id).maybeSingle()).data?.avatar_url||null};
        const blob=await buildRseenDownloadBlob("founder_id",data);const url=URL.createObjectURL(blob);preview.src=url;preview.onload=()=>URL.revokeObjectURL(url);
        const link=document.createElement("a");link.href=url;link.download="RSEEN-Founder-Golden-ID.png";document.body.append(link);link.click();link.remove();
        status.textContent="Founder golden ID generated. Scan its QR code to verify the official identity.";
      }catch(error){status.textContent=error.message||"Founder ID could not be generated.";}
      finally{generate.disabled=false;}
    };
    panelContent.append(heading,intro,preview,generate,status);
  }

  async function renderAdminIdentityPanel(){
    panelContent.innerHTML="";
    const intro=document.createElement("p");intro.textContent="Issue individual premium green-and-gold RSEEN ID cards to active administrators. EXCOS and other recognised leaders are handled in Leadership ID Cards.";
    const section=document.createElement("section");section.className="admin-record-card";
    const heading=document.createElement("h3");heading.textContent="Select an administrator";
    const select=document.createElement("select");select.style.width="100%";select.setAttribute("aria-label","Select an active RSEEN administrator");
    const placeholder=document.createElement("option");placeholder.value="";placeholder.textContent="Choose administrator";select.append(placeholder);
    const button=document.createElement("button");button.type="button";button.className="btn btn-primary";button.textContent="Generate Administrator Golden ID";
    const status=document.createElement("p");status.setAttribute("role","status");status.setAttribute("aria-live","polite");
    const preview=document.createElement("img");preview.alt="RSEEN administrator identity card preview";preview.style.cssText="display:block;width:100%;max-width:850px;height:auto;margin:16px auto;border-radius:18px;box-shadow:0 12px 34px rgba(99,72,12,.22)";
    section.append(heading,select,button,status,preview);panelContent.append(intro,section);
    let admins=[];
    try{
      status.textContent="Loading active administrators…";
      const result=await supabaseClient.rpc("get_rseen_admin_id_candidates");
      if(result.error)throw result.error;
      admins=result.data||[];
      admins.forEach(admin=>{const option=document.createElement("option");option.value=admin.user_id;option.textContent=(admin.full_name||"RSEEN Administrator")+" — "+String(admin.role||"admin").toUpperCase();select.append(option);});
      status.textContent=admins.length?admins.length+" active administrator(s) available.":"No other active administrator accounts are currently registered.";
    }catch(error){status.textContent="Administrator list could not load: "+(error.message||"Please try again.");}
    button.onclick=async()=>{
      const admin=admins.find(x=>x.user_id===select.value);
      if(!admin){status.textContent="Select an administrator first.";return;}
      button.disabled=true;preview.removeAttribute("src");status.textContent="Creating the administrator's official identity record…";
      try{
        const issued=await supabaseClient.rpc("generate_rseen_admin_identity",{p_admin_user_id:admin.user_id});
        if(issued.error)throw issued.error;
        const data=issued.data;
        const blob=await buildRseenDownloadBlob("admin_id",data);
        const url=URL.createObjectURL(blob);preview.src=url;preview.onload=()=>URL.revokeObjectURL(url);
        const link=document.createElement("a");link.href=url;link.download="RSEEN-"+String(data.full_name||"Administrator").replace(/[^a-z0-9]+/gi,"-")+"-Administrator-ID.png";document.body.append(link);link.click();link.remove();
        status.textContent="Official ID generated for "+data.full_name+". Scan its QR code to verify this administrator's own details.";
      }catch(error){status.textContent="Administrator ID could not be generated: "+(error.message||"Please try again.");}
      finally{button.disabled=false;}
    };
  }

  async function renderLeadershipIdentityPanel(){
    panelContent.innerHTML="";
    const intro=document.createElement("p");
    intro.textContent="Generate a premium RSEEN identity card for any published Leader or Student EXCOS member. Each card has its own public verification QR and a separate one-time account activation code.";
    const controls=document.createElement("section");controls.className="admin-record-card";
    const title=document.createElement("h3");title.textContent="Issue a Leadership ID";
    const select=document.createElement("select");select.style.width="100%";select.setAttribute("aria-label","Choose a published RSEEN leader");
    const blank=document.createElement("option");blank.value="";blank.textContent="Select a Leader or EXCOS member";select.append(blank);
    const classSelect=document.createElement("select");classSelect.style.cssText="width:100%;margin-top:10px";classSelect.setAttribute("aria-label","Select class for leadership identity card");
    const classBlank=document.createElement("option");classBlank.value="";classBlank.textContent="Select class / level";classSelect.append(classBlank);
    ["JSS 1","JSS 2","JSS 3","SSS 1","SSS 2","SSS 3"].forEach(level=>{const option=document.createElement("option");option.value=level;option.textContent=level;classSelect.append(option);});
    const departmentSelect=document.createElement("select");departmentSelect.style.cssText="width:100%;margin-top:10px";departmentSelect.setAttribute("aria-label","Select SSS department");departmentSelect.hidden=true; const departmentBlank=document.createElement("option");departmentBlank.value="";departmentBlank.textContent="Select SSS department";departmentSelect.append(departmentBlank); ["Science","Arts","Commercial"].forEach(name=>{const option=document.createElement("option");option.value=name;option.textContent=name;departmentSelect.append(option);}); classSelect.addEventListener("change",()=>{departmentSelect.hidden=!classSelect.value.startsWith("SSS");if(departmentSelect.hidden)departmentSelect.value="";});
    const status=document.createElement("p");status.setAttribute("role","status");status.setAttribute("aria-live","polite");
    const preview=document.createElement("img");preview.alt="Leadership identity card preview";preview.style.cssText="display:block;width:100%;max-width:850px;height:auto;margin:16px auto;border-radius:16px;box-shadow:0 10px 30px rgba(7,70,43,.16)";
    const issue=document.createElement("button");issue.type="button";issue.className="btn btn-primary";issue.textContent="Generate Leadership ID & Activation Code";
    const codeBox=document.createElement("section");codeBox.className="admin-record-card";codeBox.hidden=true;
    const codeTitle=document.createElement("h3");codeTitle.textContent="Private account activation code";
    const codeText=document.createElement("p");codeText.style.cssText="font-size:1.35rem;font-weight:900;letter-spacing:2px;overflow-wrap:anywhere";
    const codeNote=document.createElement("p");codeNote.textContent="Give this code privately to the named leader. It expires after 90 days and can be used once. Do not publish it or place it inside the QR code.";
    const copy=document.createElement("button");copy.type="button";copy.className="btn btn-secondary";copy.textContent="Copy activation code";copy.onclick=async()=>{try{await navigator.clipboard.writeText(codeText.textContent);status.textContent="Activation code copied. Share it privately with the leader."; }catch(_){status.textContent="Select and copy the activation code manually."; }};
    codeBox.append(codeTitle,codeText,codeNote,copy);
    controls.append(title,select,classSelect,departmentSelect,issue,status,preview,codeBox);
    const listSection=document.createElement("section");listSection.className="admin-record-card";
    const listTitle=document.createElement("h3");listTitle.textContent="Issued Leadership IDs";
    const list=document.createElement("div");list.className="leadership-admin-list";
    listSection.append(listTitle,list);
    panelContent.append(intro,controls,listSection);
    let leaders=[];
    async function load(){
      status.textContent="Loading published leaders…";
      const r=await supabaseClient.from("leadership_profiles").select("id,full_name,position_title,profile_category,photo_url").eq("is_published",true).order("display_order").order("full_name");
      if(r.error)throw r.error;leaders=r.data||[];
      select.innerHTML="";select.append(blank);
      leaders.forEach(x=>{const o=document.createElement("option");o.value=x.id;o.textContent=x.full_name+" — "+x.position_title+" ("+(x.profile_category==="excos"?"EXCOS":"Leader")+")";select.append(o);});
      status.textContent=leaders.length+" published leader(s) available.";
      await loadIssued();
    }
    async function loadIssued(){
      list.textContent="Loading issued IDs…";
      const r=await supabaseClient.from("leadership_identity_cards").select("id,leadership_profile_id,verification_token,account_status,identity_status,account_user_id,issued_at,leadership_profiles(full_name,position_title,profile_category)").order("issued_at",{ascending:false}).limit(200);
      if(r.error){list.textContent="Issued IDs could not load: "+r.error.message;return;}
      list.innerHTML="";
      (r.data||[]).forEach(card=>{
        const row=document.createElement("article");row.className="leadership-admin-card";
        const name=document.createElement("strong");name.textContent=card.leadership_profiles?.full_name||"RSEEN Leader";
        const meta=document.createElement("p");meta.textContent=[card.leadership_profiles?.position_title,card.leadership_profiles?.profile_category==="excos"?"EXCOS":"Leader","ID "+card.identity_status,"Account "+card.account_status,"Issued "+new Date(card.issued_at).toLocaleDateString("en-NG")].join(" · ");
        const link=document.createElement("a");link.href=location.origin+"/verify.html?type=leader&token="+encodeURIComponent(card.verification_token);link.target="_blank";link.rel="noopener noreferrer";link.textContent="Open public QR verification page";
        const actions=document.createElement("div");actions.className="admin-action-row";
        const idToggle=document.createElement("button");idToggle.type="button";idToggle.className="btn btn-secondary";idToggle.textContent=card.identity_status==="active"?"Suspend ID": "Restore ID";
        idToggle.onclick=async()=>{idToggle.disabled=true;try{const updated=await supabaseClient.rpc("admin_update_rseen_leadership_access",{p_card_id:card.id,p_identity_status:card.identity_status==="active"?"suspended":"active",p_account_status:card.account_status});if(updated.error)throw updated.error;await loadIssued();}catch(error){status.textContent=error.message||"ID status could not be changed.";idToggle.disabled=false;}};
        actions.append(idToggle);
        if(card.account_user_id){
          const accountToggle=document.createElement("button");accountToggle.type="button";accountToggle.className="btn btn-secondary";accountToggle.textContent=card.account_status==="suspended"?"Restore Account":"Suspend Account";
          accountToggle.onclick=async()=>{accountToggle.disabled=true;try{const updated=await supabaseClient.rpc("admin_update_rseen_leadership_access",{p_card_id:card.id,p_identity_status:card.identity_status,p_account_status:card.account_status==="suspended"?"active":"suspended"});if(updated.error)throw updated.error;await loadIssued();}catch(error){status.textContent=error.message||"Account status could not be changed.";accountToggle.disabled=false;}};
          actions.append(accountToggle);
        }
        row.append(name,meta,link,actions);list.append(row);
      });
      if(!(r.data||[]).length)list.textContent="No leadership IDs have been issued yet.";
    }
    issue.onclick=async()=>{
      const leader=leaders.find(x=>x.id===select.value);
      if(!leader){status.textContent="Select a published Leader or EXCOS member first.";return;}
      if(!classSelect.value){status.textContent="Select the leader's class / level (JSS 1–3 or SSS 1–3) before generating the ID.";classSelect.focus();return;}
      if(classSelect.value.startsWith("SSS")&&!departmentSelect.value){status.textContent="Select the SSS department before generating this ID.";departmentSelect.focus();return;}
      issue.disabled=true;codeBox.hidden=true;preview.removeAttribute("src");status.textContent="Creating the official identity record…";
      try{
        const result=await supabaseClient.rpc("generate_rseen_leadership_identity",{p_leadership_profile_id:leader.id});
        if(result.error)throw result.error;
        const data={...result.data,avatar_url:leader.photo_url||null,class_level:classSelect.value,department:classSelect.value.startsWith('SSS')?departmentSelect.value:null};
        const blob=await buildRseenDownloadBlob("leader_id",data);
        const url=URL.createObjectURL(blob);preview.src=url;preview.onload=()=>URL.revokeObjectURL(url);
        const a=document.createElement("a");a.href=url;a.download="RSEEN-"+String(leader.full_name).replace(/[^a-z0-9]+/gi,"-")+"-Leadership-ID.png";document.body.append(a);a.click();a.remove();
        if(data.activation_code){codeText.textContent=data.activation_code;codeBox.hidden=false;status.textContent="Leadership ID generated. Privately give the activation code to "+leader.full_name+" so they can create their account.";}
        else status.textContent="Leadership ID reissued. This leader already has a linked account, so no new activation code was created.";
        await loadIssued();
      }catch(error){status.textContent="Could not generate ID: "+(error.message||"Please try again.");}
      finally{issue.disabled=false;}
    };
    try{await load();}catch(error){status.textContent="Leadership IDs could not load: "+error.message;}
  }


  async function renderLeaderWorkspacePanel(){
    panelContent.innerHTML="";
    const auth=await supabaseClient.auth.getUser();const user=auth.data?.user;
    if(!user){renderMessage("Please sign in to access your leadership dashboard.");return;}
    const identity=await supabaseClient.from("leadership_identity_cards").select("leadership_profile_id").eq("account_user_id",user.id).eq("identity_status","active").in("account_status",["active","invited"]);
    if(identity.error){renderMessage("Leadership access could not be checked: "+identity.error.message);return;}
    const ids=(identity.data||[]).map(x=>x.leadership_profile_id).filter(Boolean);
    let query=supabaseClient.from("leadership_profiles").select("id,full_name,position_title,profile_category,appointment_status,tenure_start,tenure_end,is_published").eq("appointment_status","appointed").eq("is_published",true);
    const linked=await supabaseClient.from("leadership_profiles").select("id,full_name,position_title,profile_category,appointment_status,tenure_start,tenure_end,is_published").eq("student_user_id",user.id).eq("appointment_status","appointed").eq("is_published",true);
    if(linked.error){renderMessage("Your leadership appointment could not be loaded: "+linked.error.message);return;}
    const profiles=[...(linked.data||[])];
    if(ids.length){const byCard=await query.in("id",ids);if(byCard.error){renderMessage("Your leadership appointment could not be loaded: "+byCard.error.message);return;}profiles.push(...(byCard.data||[]));}
    const unique=[...new Map(profiles.map(p=>[p.id,p])).values()];
    if(!unique.length){const note=document.createElement("section");note.className="admin-record-card";note.innerHTML="<h3>Leadership access not available</h3><p>This dashboard is reserved for officially appointed, published RSEEN leaders and EXCOS members whose account is linked to their appointment.</p>";panelContent.append(note);return;}
    const hero=document.createElement("section");hero.className="excos-panel-hero";const h=document.createElement("h3");h.textContent="Your Leadership Workspace";const p=document.createElement("p");p.textContent="Use this space to fulfil your official responsibilities. Submissions are reviewed by RSEEN administration before publication.";hero.append(h,p);panelContent.append(hero);
    const profileSelect=document.createElement("select");profileSelect.setAttribute("aria-label","Select leadership appointment");
    unique.forEach(item=>{const o=document.createElement("option");o.value=item.id;o.textContent=item.full_name+" — "+item.position_title;profileSelect.append(o);});
    const tenure=document.createElement("p");const updateTenure=()=>{const x=unique.find(y=>y.id===profileSelect.value);tenure.textContent="Appointment: "+(x?.appointment_status||"appointed")+" · Tenure: "+(x?.tenure_start||"Not specified")+" to "+(x?.tenure_end||"Not specified");};profileSelect.onchange=updateTenure;panelContent.append(profileSelect,tenure);updateTenure();
    const section=(title)=>{const s=document.createElement("section");s.className="admin-record-card";const t=document.createElement("h3");t.textContent=title;s.append(t);panelContent.append(s);return s;};
    const reportSection=section("Monthly Activity Report");
    const reportForm=document.createElement("form");reportForm.className="leadership-admin-form";
    const month=document.createElement("input");month.type="month";month.required=true;month.value=new Date().toISOString().slice(0,7);
    const reportTitle=document.createElement("input");reportTitle.required=true;reportTitle.maxLength=160;reportTitle.placeholder="Report title";
    const reportBody=document.createElement("textarea");reportBody.required=true;reportBody.minLength=10;reportBody.maxLength=8000;reportBody.rows=5;reportBody.placeholder="Describe your activities, achievements, challenges and next steps.";
    const submitReport=document.createElement("button");submitReport.type="submit";submitReport.className="btn btn-primary";submitReport.textContent="Submit monthly report";
    reportForm.append(document.createTextNode("Reporting month"),month,reportTitle,reportBody,submitReport);reportSection.append(reportForm);
    const reportList=document.createElement("div");reportSection.append(reportList);
    const loadReports=async()=>{reportList.innerHTML="";const r=await supabaseClient.from("rseen_leadership_reports").select("id,report_month,report_title,status,admin_feedback,created_at").eq("leader_profile_id",profileSelect.value).order("report_month",{ascending:false}).limit(12);if(r.error){reportList.textContent="Reports could not load: "+r.error.message;return;}if(!r.data?.length){reportList.textContent="No reports submitted yet.";return;}r.data.forEach(x=>{const item=document.createElement("p");item.textContent=x.report_month+" · "+x.report_title+" · "+x.status.toUpperCase()+(x.admin_feedback?" · Admin: "+x.admin_feedback:"");reportList.append(item);});};
    reportForm.onsubmit=async e=>{e.preventDefault();submitReport.disabled=true;const r=await supabaseClient.from("rseen_leadership_reports").insert({leader_profile_id:profileSelect.value,submitted_by:user.id,report_month:month.value+"-01",report_title:reportTitle.value.trim(),report_body:reportBody.value.trim()});submitReport.disabled=false;if(r.error){reportList.textContent="Report not submitted: "+r.error.message;}else{reportTitle.value="";reportBody.value="";await loadReports();}};
    const annSection=section("Submit an Announcement for Approval");
    const annForm=document.createElement("form");annForm.className="leadership-admin-form";const annTitle=document.createElement("input");annTitle.required=true;annTitle.maxLength=160;annTitle.placeholder="Announcement title";const annBody=document.createElement("textarea");annBody.required=true;annBody.maxLength=4000;annBody.rows=4;annBody.placeholder="Write the announcement for admin review.";const annSubmit=document.createElement("button");annSubmit.type="submit";annSubmit.className="btn btn-primary";annSubmit.textContent="Send for admin approval";annForm.append(annTitle,annBody,annSubmit);annSection.append(annForm);
    const annList=document.createElement("div");annSection.append(annList);const loadAnnouncements=async()=>{annList.innerHTML="";const r=await supabaseClient.from("rseen_leadership_announcements").select("title,status,admin_feedback,created_at").eq("leader_profile_id",profileSelect.value).order("created_at",{ascending:false}).limit(15);if(r.error){annList.textContent="Submissions could not load: "+r.error.message;return;}if(!r.data?.length){annList.textContent="No announcements submitted.";return;}r.data.forEach(x=>{const q=document.createElement("p");q.textContent=x.title+" · "+x.status.toUpperCase()+(x.admin_feedback?" · "+x.admin_feedback:"");annList.append(q);});};
    annForm.onsubmit=async e=>{e.preventDefault();annSubmit.disabled=true;const r=await supabaseClient.from("rseen_leadership_announcements").insert({leader_profile_id:profileSelect.value,submitted_by:user.id,title:annTitle.value.trim(),message:annBody.value.trim()});annSubmit.disabled=false;if(r.error){annList.textContent="Announcement not submitted: "+r.error.message;}else{annTitle.value="";annBody.value="";await loadAnnouncements();}};
    const resignation=section("Resignation Request");const resignForm=document.createElement("form");resignForm.className="leadership-admin-form";const reason=document.createElement("textarea");reason.required=true;reason.minLength=10;reason.maxLength=3000;reason.rows=4;reason.placeholder="Explain why you are requesting to resign from this appointment.";const resignButton=document.createElement("button");resignButton.type="submit";resignButton.className="btn btn-secondary";resignButton.textContent="Submit resignation request";resignForm.append(reason,resignButton);const resignStatus=document.createElement("div");resignation.append(resignForm,resignStatus);resignForm.onsubmit=async e=>{e.preventDefault();resignButton.disabled=true;const r=await supabaseClient.from("rseen_leadership_resignation_requests").insert({leader_profile_id:profileSelect.value,requested_by:user.id,reason:reason.value.trim()});resignButton.disabled=false;resignStatus.textContent=r.error?"Request not submitted: "+r.error.message:"Resignation request submitted for administrative review.";if(!r.error)reason.value="";};const evaluations=section("Performance Reviews");const evaluationList=document.createElement("div");evaluations.append(evaluationList);const loadEvaluations=async()=>{evaluationList.innerHTML="";const r=await supabaseClient.from("rseen_leadership_evaluations").select("period_start,period_end,rating,strengths,improvement_notes,created_at").eq("leader_profile_id",profileSelect.value).order("created_at",{ascending:false}).limit(12);if(r.error){evaluationList.textContent="Performance reviews could not load: "+r.error.message;return;}if(!r.data?.length){evaluationList.textContent="No performance reviews recorded yet.";return;}r.data.forEach(x=>{const card=document.createElement("article");card.className="leadership-admin-card";const title=document.createElement("strong");title.textContent="Rating: "+x.rating+"/5 · "+x.period_start+" to "+x.period_end;const strengths=document.createElement("p");strengths.textContent="Strengths: "+(x.strengths||"Not specified");const improve=document.createElement("p");improve.textContent="Development: "+(x.improvement_notes||"Not specified");card.append(title,strengths,improve);evaluationList.append(card);});};const messages=section("Official Messages");const messageList=document.createElement("div");messages.append(messageList);const inbox=await supabaseClient.from("rseen_leadership_messages").select("subject,message,created_at,read_at").eq("recipient_user_id",user.id).order("created_at",{ascending:false}).limit(30);if(inbox.error)messageList.textContent="Messages could not load: "+inbox.error.message;else if(!inbox.data?.length)messageList.textContent="No official messages yet.";else inbox.data.forEach(x=>{const item=document.createElement("article");const title=document.createElement("strong");title.textContent=x.subject;const body=document.createElement("p");body.textContent=x.message;const date=document.createElement("small");date.textContent=new Date(x.created_at).toLocaleString();item.append(title,body,date);messageList.append(item);});
    const meetings=section("Leadership Meetings & Attendance");const meetingList=document.createElement("div");meetings.append(meetingList);const allMeetings=await supabaseClient.from("rseen_leadership_meetings").select("id,title,description,starts_at,location,status").order("starts_at",{ascending:false}).limit(30);if(allMeetings.error)meetingList.textContent="Meetings could not load: "+allMeetings.error.message;else if(!allMeetings.data?.length)meetingList.textContent="No meetings have been scheduled.";else for(const m of allMeetings.data){const item=document.createElement("article");const title=document.createElement("strong");title.textContent=m.title;const detail=document.createElement("p");detail.textContent=new Date(m.starts_at).toLocaleString()+" · "+(m.location||"Location to be announced")+" · "+m.status.toUpperCase();item.append(title,detail);const att=await supabaseClient.from("rseen_leadership_meeting_attendance").select("attendance_status").eq("meeting_id",m.id).in("leader_profile_id",unique.map(x=>x.id));if(!att.error&&att.data?.length){const a=document.createElement("small");a.textContent="Attendance: "+att.data.map(x=>x.attendance_status).join(", ");item.append(a);}meetingList.append(item);}
    profileSelect.addEventListener("change",()=>{loadReports();loadAnnouncements();loadEvaluations();});await loadReports();await loadAnnouncements();await loadEvaluations();
  }

  async function renderLeadershipManagementPanel(){
    panelContent.innerHTML="";
    const intro=document.createElement("p");intro.textContent="The Founder and authorised administrators manage official appointments, tenure, reports, announcements, meetings and performance records here.";panelContent.append(intro);
    const status=document.createElement("p");status.setAttribute("role","status");panelContent.append(status);
    const section=(title)=>{const s=document.createElement("section");s.className="admin-record-card";const h=document.createElement("h3");h.textContent=title;s.append(h);panelContent.append(s);return s;};
    const directory=section("Official Leadership Register");const list=document.createElement("div");directory.append(list);
    const refresh=async()=>{list.innerHTML="";const r=await supabaseClient.from("leadership_profiles").select("id,full_name,position_title,profile_category,appointment_status,tenure_start,tenure_end,is_published,appointed_on").order("profile_category").order("full_name");if(r.error){list.textContent="Register could not load: "+r.error.message;return;}if(!r.data?.length){list.textContent="No leadership profiles have been created.";return;}r.data.forEach(person=>{const card=document.createElement("article");card.className="leadership-admin-card";const name=document.createElement("strong");name.textContent=person.full_name;const meta=document.createElement("p");meta.textContent=(person.profile_category==="excos"?"EXCOS":"Leader")+" · "+person.position_title+" · "+(person.is_published?"Published":"Unpublished");const state=document.createElement("select");["appointed","suspended","ended","resigned"].forEach(v=>{const o=document.createElement("option");o.value=v;o.textContent=v.charAt(0).toUpperCase()+v.slice(1);state.append(o);});state.value=person.appointment_status||"appointed";const start=document.createElement("input");start.type="date";start.value=person.tenure_start||person.appointed_on||"";const end=document.createElement("input");end.type="date";end.value=person.tenure_end||"";const letter=document.createElement("button");letter.type="button";letter.className="btn btn-secondary";letter.textContent="Print appointment letter";letter.onclick=()=>{const w=window.open("","_blank");if(!w){status.textContent="Allow pop-ups to print the appointment letter.";return;}const escapeHtml=v=>String(v||"").replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));w.document.write("<!doctype html><html><head><title>RSEEN Appointment Letter</title><style>body{font-family:Arial,sans-serif;color:#163d2b;padding:45px;line-height:1.65}h1{color:#087a49}small{color:#666}</style></head><body><h1>RSEEN</h1><h2>OFFICIAL LEADERSHIP APPOINTMENT</h2><p>Date: "+new Date().toLocaleDateString()+"</p><p>Dear <b>"+escapeHtml(person.full_name)+"</b>,</p><p>We are pleased to formally recognise your appointment as <b>"+escapeHtml(person.position_title)+"</b> in the RULCONDER Student Educational Examination Nation (RSEEN).</p><p>Your appointment tenure is "+escapeHtml(start.value||"as assigned")+" to "+escapeHtml(end.value||"until further notice")+". You are expected to uphold RSEEN values, fulfil your assigned responsibilities and follow official policies.</p><p>Congratulations on your appointment.</p><p><b>Founder & CEO</b><br/>RSEEN</p><small>Official appointment record generated by RSEEN.</small><script>window.onload=()=>window.print()<\/script></body></html>");w.document.close();};const save=document.createElement("button");save.type="button";save.className="btn btn-primary";save.textContent="Save appointment";save.onclick=async()=>{save.disabled=true;const u=await supabaseClient.from("leadership_profiles").update({appointment_status:state.value,tenure_start:start.value||null,tenure_end:end.value||null,updated_at:new Date().toISOString()}).eq("id",person.id);save.disabled=false;status.textContent=u.error?"Appointment not updated: "+u.error.message:"Appointment details updated for "+person.full_name+".";await refresh();};card.append(name,meta,state,start,end,save);list.append(card);});};await refresh();
    const reports=section("Review Monthly Activity Reports");const reportList=document.createElement("div");reports.append(reportList);const loadReports=async()=>{reportList.innerHTML="";const r=await supabaseClient.from("rseen_leadership_reports").select("id,leader_profile_id,report_month,report_title,report_body,status,admin_feedback,created_at,leadership_profiles(full_name,position_title)").order("created_at",{ascending:false}).limit(100);if(r.error){reportList.textContent="Reports unavailable: "+r.error.message;return;}if(!r.data?.length){reportList.textContent="No activity reports submitted.";return;}r.data.forEach(x=>{const card=document.createElement("article");card.className="leadership-admin-card";const h=document.createElement("h4");h.textContent=(x.leadership_profiles?.full_name||"Leader")+" — "+x.report_title;const body=document.createElement("p");body.textContent=x.report_month+" · "+x.report_body;const state=document.createElement("select");["submitted","reviewed","needs_revision"].forEach(v=>{const o=document.createElement("option");o.value=v;o.textContent=v;state.append(o);});state.value=x.status;const feedback=document.createElement("textarea");feedback.rows=2;feedback.placeholder="Feedback to leader";feedback.value=x.admin_feedback||"";const save=document.createElement("button");save.type="button";save.className="btn btn-secondary";save.textContent="Save review";save.onclick=async()=>{save.disabled=true;const u=await supabaseClient.from("rseen_leadership_reports").update({status:state.value,admin_feedback:feedback.value.trim()||null,reviewed_by:(await supabaseClient.auth.getUser()).data.user.id,reviewed_at:new Date().toISOString()}).eq("id",x.id);save.disabled=false;status.textContent=u.error?"Review not saved: "+u.error.message:"Report review saved.";await loadReports();};card.append(h,body,state,feedback,save);reportList.append(card);});};await loadReports();
    const announcements=section("Approve Leadership Announcements");const annList=document.createElement("div");announcements.append(annList);const loadAnnouncements=async()=>{annList.innerHTML="";const r=await supabaseClient.from("rseen_leadership_announcements").select("id,title,message,status,created_at,leadership_profiles(full_name,position_title)").order("created_at",{ascending:false}).limit(100);if(r.error){annList.textContent="Announcements unavailable: "+r.error.message;return;}if(!r.data?.length){annList.textContent="No announcements submitted.";return;}r.data.forEach(x=>{const card=document.createElement("article");card.className="leadership-admin-card";const h=document.createElement("h4");h.textContent=x.title+" — "+(x.leadership_profiles?.full_name||"Leader");const body=document.createElement("p");body.textContent=x.message;const state=document.createElement("select");["pending","approved","rejected"].forEach(v=>{const o=document.createElement("option");o.value=v;o.textContent=v;state.append(o);});state.value=x.status;const feedback=document.createElement("textarea");feedback.rows=2;feedback.placeholder="Optional admin feedback";const save=document.createElement("button");save.type="button";save.className="btn btn-secondary";save.textContent="Save decision";save.onclick=async()=>{save.disabled=true;const u=await supabaseClient.from("rseen_leadership_announcements").update({status:state.value,admin_feedback:feedback.value.trim()||null,reviewed_by:(await supabaseClient.auth.getUser()).data.user.id,reviewed_at:new Date().toISOString()}).eq("id",x.id);save.disabled=false;status.textContent=u.error?"Decision not saved: "+u.error.message:"Announcement decision saved.";await loadAnnouncements();};card.append(h,body,state,feedback,save);annList.append(card);});};await loadAnnouncements();
    const evaluation=section("Performance Evaluation");const evaluationForm=document.createElement("form");evaluationForm.className="leadership-admin-form";const evalPerson=document.createElement("select");evalPerson.required=true;const profilesForReview=await supabaseClient.from("leadership_profiles").select("id,full_name,position_title").order("full_name");(profilesForReview.data||[]).forEach(x=>{const o=document.createElement("option");o.value=x.id;o.textContent=x.full_name+" — "+x.position_title;evalPerson.append(o);});const periodStart=document.createElement("input");periodStart.type="date";periodStart.required=true;const periodEnd=document.createElement("input");periodEnd.type="date";periodEnd.required=true;const rating=document.createElement("select");[1,2,3,4,5].forEach(n=>{const o=document.createElement("option");o.value=String(n);o.textContent=n+" / 5";rating.append(o);});const strengths=document.createElement("textarea");strengths.rows=3;strengths.placeholder="Strengths and contributions";const improvement=document.createElement("textarea");improvement.rows=3;improvement.placeholder="Areas for improvement and support";const evalSave=document.createElement("button");evalSave.type="submit";evalSave.className="btn btn-primary";evalSave.textContent="Save performance evaluation";evaluationForm.append(evalPerson,periodStart,periodEnd,rating,strengths,improvement,evalSave);evaluation.append(evaluationForm);evaluationForm.onsubmit=async e=>{e.preventDefault();if(periodEnd.value<periodStart.value){status.textContent="Evaluation end date cannot be before start date.";return;}evalSave.disabled=true;const user=(await supabaseClient.auth.getUser()).data.user;const r=await supabaseClient.from("rseen_leadership_evaluations").insert({leader_profile_id:evalPerson.value,evaluated_by:user.id,period_start:periodStart.value,period_end:periodEnd.value,rating:Number(rating.value),strengths:strengths.value.trim()||null,improvement_notes:improvement.value.trim()||null});evalSave.disabled=false;status.textContent=r.error?"Evaluation not saved: "+r.error.message:"Leadership performance evaluation saved.";if(!r.error)evaluationForm.reset();};const resignationReview=section("Review Resignation Requests");const resignationList=document.createElement("div");resignationReview.append(resignationList);const loadResignations=async()=>{resignationList.innerHTML="";const r=await supabaseClient.from("rseen_leadership_resignation_requests").select("id,leader_profile_id,reason,status,admin_feedback,created_at,leadership_profiles(full_name,position_title)").order("created_at",{ascending:false}).limit(100);if(r.error){resignationList.textContent="Resignation requests unavailable: "+r.error.message;return;}if(!r.data?.length){resignationList.textContent="No resignation requests.";return;}r.data.forEach(x=>{const card=document.createElement("article");card.className="leadership-admin-card";const h=document.createElement("h4");h.textContent=(x.leadership_profiles?.full_name||"Leader")+" — "+(x.leadership_profiles?.position_title||"");const body=document.createElement("p");body.textContent=x.reason;const state=document.createElement("select");["pending","approved","rejected"].forEach(v=>{const o=document.createElement("option");o.value=v;o.textContent=v;state.append(o);});state.value=x.status;const feedback=document.createElement("textarea");feedback.rows=2;feedback.placeholder="Admin decision note";feedback.value=x.admin_feedback||"";const save=document.createElement("button");save.type="button";save.className="btn btn-secondary";save.textContent="Save decision";save.onclick=async()=>{save.disabled=true;const admin=(await supabaseClient.auth.getUser()).data.user;const u=await supabaseClient.from("rseen_leadership_resignation_requests").update({status:state.value,admin_feedback:feedback.value.trim()||null,reviewed_by:admin.id,reviewed_at:new Date().toISOString()}).eq("id",x.id);if(!u.error&&state.value==="approved"){const close=await supabaseClient.from("leadership_profiles").update({appointment_status:"resigned",is_published:false,updated_at:new Date().toISOString()}).eq("id",x.leader_profile_id);if(close.error)status.textContent="Request approved but appointment update failed: "+close.error.message;}save.disabled=false;status.textContent=u.error?"Decision not saved: "+u.error.message:"Resignation decision saved.";await loadResignations();await refresh();};card.append(h,body,state,feedback,save);resignationList.append(card);});};await loadResignations();const messages=section("Send an Official Leadership Message");const messageForm=document.createElement("form");messageForm.className="leadership-admin-form";const recipient=document.createElement("select");recipient.required=true;recipient.innerHTML="<option value=''>Select a leader account</option>";const profilesForMessages=await supabaseClient.from("leadership_profiles").select("id,full_name,position_title,student_user_id").eq("is_published",true);const identityRows=await supabaseClient.from("leadership_identity_cards").select("leadership_profile_id,account_user_id").eq("identity_status","active").in("account_status",["active","invited"]);const accountByProfile=new Map((identityRows.data||[]).map(x=>[x.leadership_profile_id,x.account_user_id]));const recipients=[];for(const p of profilesForMessages.data||[]){const uid=p.student_user_id||accountByProfile.get(p.id);if(uid&&!recipients.some(x=>x.uid===uid)){recipients.push({uid,name:p.full_name,position:p.position_title});const o=document.createElement("option");o.value=uid;o.textContent=p.full_name+" — "+p.position_title;recipient.append(o);}}const messageSubject=document.createElement("input");messageSubject.required=true;messageSubject.maxLength=160;messageSubject.placeholder="Message subject";const messageBody=document.createElement("textarea");messageBody.required=true;messageBody.maxLength=4000;messageBody.rows=4;messageBody.placeholder="Write an official message to this leader.";const sendMessage=document.createElement("button");sendMessage.type="submit";sendMessage.className="btn btn-primary";sendMessage.textContent="Send official message";messageForm.append(recipient,messageSubject,messageBody,sendMessage);messages.append(messageForm);messageForm.onsubmit=async e=>{e.preventDefault();sendMessage.disabled=true;const admin=(await supabaseClient.auth.getUser()).data.user;const r=await supabaseClient.from("rseen_leadership_messages").insert({recipient_user_id:recipient.value,sent_by:admin.id,subject:messageSubject.value.trim(),message:messageBody.value.trim()});sendMessage.disabled=false;status.textContent=r.error?"Message not sent: "+r.error.message:"Official message sent.";if(!r.error)messageForm.reset();};const meeting=section("Schedule an Official Meeting");const meetingRegister=document.createElement("div");meeting.append(meetingRegister);const loadMeetingRegister=async()=>{meetingRegister.innerHTML="";const mr=await supabaseClient.from("rseen_leadership_meetings").select("id,title,starts_at,status").order("starts_at",{ascending:false}).limit(30);if(mr.error){meetingRegister.textContent="Meeting register unavailable: "+mr.error.message;return;}if(!mr.data?.length){meetingRegister.textContent="No meetings scheduled yet.";return;}for(const m of mr.data){const card=document.createElement("article");card.className="leadership-admin-card";const h=document.createElement("h4");h.textContent=m.title+" · "+new Date(m.starts_at).toLocaleString();card.append(h);for(const person of (await supabaseClient.from("leadership_profiles").select("id,full_name,position_title").eq("is_published",true).eq("appointment_status","appointed").order("full_name")).data||[]){const row=document.createElement("label");row.className="leadership-check-field";const select=document.createElement("select");["pending","present","absent","excused"].forEach(v=>{const o=document.createElement("option");o.value=v;o.textContent=v;select.append(o);});const existing=await supabaseClient.from("rseen_leadership_meeting_attendance").select("attendance_status").eq("meeting_id",m.id).eq("leader_profile_id",person.id).maybeSingle();select.value=existing.data?.attendance_status||"pending";select.onchange=async()=>{const user=(await supabaseClient.auth.getUser()).data.user;const saved=await supabaseClient.from("rseen_leadership_meeting_attendance").upsert({meeting_id:m.id,leader_profile_id:person.id,attendance_status:select.value,marked_by:user.id,marked_at:new Date().toISOString()},{onConflict:"meeting_id,leader_profile_id"});status.textContent=saved.error?"Attendance not saved: "+saved.error.message:"Attendance updated for "+person.full_name+".";};row.append(document.createTextNode(person.full_name+" ("+person.position_title+") "),select);card.append(row);}meetingRegister.append(card);}};await loadMeetingRegister();const form=document.createElement("form");form.className="leadership-admin-form";const title=document.createElement("input");title.required=true;title.placeholder="Meeting title";const date=document.createElement("input");date.type="datetime-local";date.required=true;const location=document.createElement("input");location.placeholder="Meeting location or online link";const description=document.createElement("textarea");description.rows=3;description.placeholder="Meeting agenda / instructions";const saveMeeting=document.createElement("button");saveMeeting.type="submit";saveMeeting.className="btn btn-primary";saveMeeting.textContent="Schedule meeting";form.append(title,date,location,description,saveMeeting);meeting.append(form);form.onsubmit=async e=>{e.preventDefault();saveMeeting.disabled=true;const user=(await supabaseClient.auth.getUser()).data.user;const r=await supabaseClient.from("rseen_leadership_meetings").insert({title:title.value.trim(),starts_at:new Date(date.value).toISOString(),location:location.value.trim()||null,description:description.value.trim()||null,created_by:user.id});saveMeeting.disabled=false;status.textContent=r.error?"Meeting not saved: "+r.error.message:"Leadership meeting scheduled.";if(!r.error){form.reset();await loadMeetingRegister();}};
  }

  async function renderLeadershipAdmin(mode) {
    panelContent.innerHTML="";
    const intro=document.createElement("p");intro.className="leadership-admin-intro";
    intro.textContent=mode==="add"?"Create an official profile for a selected RSEEN leader. You can save it privately and publish it when ready.":"Select a leader to edit their details, update media, change publication status or remove the profile.";
    panelContent.append(intro);
    const status=document.createElement("p");status.className="leadership-admin-status";status.setAttribute("role","status");panelContent.append(status);
    const list=document.createElement("div");list.className="leadership-admin-list";panelContent.append(list);
    const form=document.createElement("form");form.className="leadership-admin-form";form.hidden=true;panelContent.append(form);
    let editing=null;
    const loadList=async()=>{
      list.textContent="Loading leadership profiles…";
      const response=await supabaseClient.from("leadership_profiles").select("*").order("display_order").order("full_name");
      if(response.error){list.textContent="Could not load leaders: "+response.error.message;return;}
      list.innerHTML="";
      if(!response.data?.length){const p=document.createElement("p");p.textContent="No leaders have been added yet.";list.append(p);}
      (response.data||[]).forEach(leader=>{
        const card=document.createElement("article");card.className="leadership-admin-card";
        const title=document.createElement("strong");title.textContent=leader.full_name;
        const meta=document.createElement("p");meta.textContent=(leader.profile_category==="excos"?"EXCOS":"Leader")+" · "+leader.position_title+" · "+(leader.is_published?"Published":"Draft");
        const actions=document.createElement("div");actions.className="leadership-admin-actions";
        const edit=document.createElement("button");edit.type="button";edit.className="btn btn-secondary";edit.textContent="Edit";edit.onclick=()=>buildForm(leader);
        const publish=document.createElement("button");publish.type="button";publish.className="btn btn-secondary";publish.textContent=leader.is_published?"Unpublish":"Publish";
        publish.onclick=async()=>{publish.disabled=true;const update=await supabaseClient.from("leadership_profiles").update({is_published:!leader.is_published,updated_at:new Date().toISOString()}).eq("id",leader.id);if(update.error){status.textContent="Could not update publication: "+update.error.message;publish.disabled=false;}else{status.textContent="Publication status updated.";await loadList();await renderLeadershipCouncil();}};
        const remove=document.createElement("button");remove.type="button";remove.className="btn btn-secondary";remove.textContent="Delete";remove.onclick=async()=>{if(!window.confirm("Delete the profile for "+leader.full_name+"? This cannot be undone."))return;remove.disabled=true;const del=await supabaseClient.from("leadership_profiles").delete().eq("id",leader.id);if(del.error){status.textContent="Could not delete profile: "+del.error.message;remove.disabled=false;}else{status.textContent="Leader profile deleted.";await loadList();await renderLeadershipCouncil();}};
        actions.append(edit,publish,remove);card.append(title,meta,actions);list.append(card);
      });
    };
    const fields=[
      ["full_name","Leader full name","text",true],["position_title","Leadership position / title","text",true],
      ["biography","Short biography","textarea"],["vision","Vision for RSEEN","textarea"],
      ["responsibilities","Main responsibilities","textarea"],["student_message","Message to students (optional)","textarea"]
    ];
    function buildForm(leader=null){
      editing=leader;
      form.innerHTML="";
      const heading=document.createElement("h3");heading.textContent=leader?"Edit profile":"New profile";form.append(heading);
      const categoryWrap=document.createElement("label");categoryWrap.className="leadership-form-field";categoryWrap.textContent="Profile category — choose where this person will appear";
      const category=document.createElement("select");category.name="profile_category";category.required=true;
      [["leader","Leader — existing Leadership panel"],["excos","EXCOS — student executive panel"]].forEach(([value,label])=>{const option=document.createElement("option");option.value=value;option.textContent=label;category.append(option);});
      category.value=leader?.profile_category==="excos"?"excos":"leader";categoryWrap.append(category);form.append(categoryWrap);
      const studentLinkWrap=document.createElement("div");studentLinkWrap.className="leadership-student-link";
      const studentCodeLabel=document.createElement("label");studentCodeLabel.className="leadership-form-field";studentCodeLabel.textContent="Student registration number (required for EXCOS)";
      const studentCodeInput=document.createElement("input");studentCodeInput.type="text";studentCodeInput.name="student_code_lookup";studentCodeInput.placeholder="Enter the student's RSEEN registration number";studentCodeInput.autocomplete="off";studentCodeInput.value=leader?.student_code||"";
      const studentLookupButton=document.createElement("button");studentLookupButton.type="button";studentLookupButton.className="btn btn-secondary";studentLookupButton.textContent="Find student";
      const studentLookupStatus=document.createElement("p");studentLookupStatus.setAttribute("role","status");studentLookupStatus.textContent=leader?.student_user_id?"Linked student: "+(leader.student_code||"Registration number saved"):"Enter the registration number to retrieve the registered student profile.";
      const studentPreview=document.createElement("div");studentPreview.className="leadership-student-preview";studentPreview.hidden=true;
      studentCodeLabel.append(studentCodeInput);studentLinkWrap.append(studentCodeLabel,studentLookupButton,studentLookupStatus,studentPreview);form.append(studentLinkWrap);
      let linkedStudent=leader?.student_user_id?{user_id:leader.student_user_id,student_code:leader.student_code||""}:null;
      const toggleStudentLink=()=>{studentLinkWrap.hidden=category.value!=="excos";studentCodeInput.required=category.value==="excos";};
      category.addEventListener("change",toggleStudentLink);toggleStudentLink();
      studentCodeInput.addEventListener("input",()=>{linkedStudent=null;studentPreview.hidden=true;const nameInput=form.elements.namedItem("full_name");if(nameInput){nameInput.readOnly=false;nameInput.removeAttribute("aria-readonly");}studentLookupStatus.textContent="Registration number changed. Find the student again before saving.";});
      studentLookupButton.addEventListener("click",async()=>{
        const code=studentCodeInput.value.trim();if(!code){studentLookupStatus.textContent="Enter a student registration number first.";return;}
        studentLookupButton.disabled=true;studentLookupStatus.textContent="Searching registered RSEEN students…";
        try{
          const found=await supabaseClient.rpc("admin_find_rseen_student",{p_student_code:code});
          if(found.error)throw found.error;
          const match=found.data;
          if(!match?.found)throw new Error(match?.message||"No registered student was found with that registration number.");
          linkedStudent=match;
          const nameInput=form.elements.namedItem("full_name");if(nameInput){nameInput.value=match.full_name||"";nameInput.readOnly=true;nameInput.setAttribute("aria-readonly","true");}
          studentLookupStatus.textContent="Student found: "+(match.full_name||"Student")+" · "+(match.class_level||"Class not set")+" · "+(match.student_code||"");
          studentPreview.hidden=false;studentPreview.innerHTML="";
          const photo=document.createElement("img");photo.alt="Student profile photo";photo.src=match.avatar_url||"/assets/rseen-logo.svg";photo.style.cssText="width:76px;height:76px;object-fit:cover;border-radius:14px;border:2px solid #d6e7dc";
          const details=document.createElement("div");details.className="leadership-student-preview-details";
          const line=document.createElement("strong");line.textContent=match.full_name||"Registered student";
          const meta=document.createElement("p");meta.textContent=[match.student_code,match.class_level,match.department,match.school_name,match.country_of_study||match.nationality].filter(Boolean).join(" · ");
          details.append(line,meta);studentPreview.append(photo,details);
        }catch(error){linkedStudent=null;studentLookupStatus.textContent=error.message||"Student lookup failed.";}
        finally{studentLookupButton.disabled=false;}
      });
      fields.forEach(([key,label,type,required])=>{
        const wrap=document.createElement("label");wrap.className="leadership-form-field";wrap.textContent=label;
        let input;
        if(type==="textarea"){input=document.createElement("textarea");input.rows=3;}
        else{input=document.createElement("input");input.type=type;}
        input.name=key;input.value=key==="social_links"?JSON.stringify(leader?.[key]||{},null,2):safeText(leader?.[key]);if(required)input.required=true;
        wrap.append(input);form.append(wrap);
      });
      const mediaHeading=document.createElement("h4");mediaHeading.textContent="Profile photos (maximum 2)";form.append(mediaHeading);
      const photoInputs=[];[1,2].forEach((number)=>{const wrap=document.createElement("label");wrap.className="leadership-form-field";wrap.textContent="Photo "+number+(number===1?" (main photo)":" (optional second photo)");const input=document.createElement("input");input.type="file";input.name=number===1?"photo_file":"second_photo_file";input.accept="image/jpeg,image/png,image/webp,image/gif";input.addEventListener("change",()=>{if(input.files?.[0]&&input.files[0].size>10*1024*1024){status.textContent="Each photo must be 10 MB or smaller.";input.value="";}});wrap.append(input);form.append(wrap);photoInputs.push(input);});
      const videoHeading=document.createElement("h4");videoHeading.textContent="Introduction video (maximum 1)";form.append(videoHeading);
      const videoWrap=document.createElement("label");videoWrap.className="leadership-form-field";videoWrap.textContent="Upload one introduction / leadership video";const videoInput=document.createElement("input");videoInput.type="file";videoInput.name="intro_video_file";videoInput.accept="video/mp4,video/webm,video/quicktime";videoInput.addEventListener("change",()=>{if(videoInput.files?.[0]&&videoInput.files[0].size>50*1024*1024){status.textContent="The video must be 50 MB or smaller.";videoInput.value="";}});videoWrap.append(videoInput);form.append(videoWrap);
      const featuredLabel=document.createElement("label");featuredLabel.className="leadership-check-field";
      const featured=document.createElement("input");featured.type="checkbox";featured.name="is_featured";featured.checked=!!leader?.is_featured;featuredLabel.append(featured,document.createTextNode(" Feature this leader (special large profile at the top)"));form.append(featuredLabel);
      const publishedLabel=document.createElement("label");publishedLabel.className="leadership-check-field";
      const published=document.createElement("input");published.type="checkbox";published.name="is_published";published.checked=leader?!!leader.is_published:category.value==="excos";category.addEventListener("change",()=>{if(!leader&&category.value==="excos")published.checked=true;});publishedLabel.append(published,document.createTextNode(" Publish this profile publicly"));form.append(publishedLabel);
      
      const actions=document.createElement("div");actions.className="leadership-admin-actions";
      const save=document.createElement("button");save.type="submit";save.className="btn btn-primary";save.textContent=leader?"Save changes":"Add profile";
      const cancel=document.createElement("button");cancel.type="button";cancel.className="btn btn-secondary";cancel.textContent="Cancel";cancel.onclick=()=>{form.hidden=true;editing=null;};
      actions.append(save,cancel);form.append(actions);form.hidden=false;form.scrollIntoView({behavior:"smooth",block:"start"});
    }
    form.onsubmit=async event=>{
      event.preventDefault();const save=form.querySelector('button[type="submit"]');save.disabled=true;status.textContent="Saving leader profile…";
      try{
        const payload={};
        fields.forEach(([key])=>{const input=form.elements.namedItem(key);let value=input.value.trim();if(value==="")value=null;payload[key]=value;});
        payload.profile_category=form.elements.namedItem("profile_category").value;payload.is_featured=form.elements.namedItem("is_featured").checked;payload.is_published=form.elements.namedItem("is_published").checked;
        if(payload.profile_category==="excos"){
          if(!linkedStudent?.user_id)throw new Error("Find and link the student using their RSEEN registration number before saving an EXCOS appointment.");
          payload.student_user_id=linkedStudent.user_id;payload.student_code=linkedStudent.student_code;
          payload.full_name=String(linkedStudent.full_name||form.elements.namedItem("full_name").value).trim();
        }else{payload.student_user_id=null;payload.student_code=null;}
        const session=(await supabaseClient.auth.getSession()).data.session;if(!session?.user)throw new Error("Please sign in again as an administrator.");
        const uploadFile=async(inputName,kind)=>{
          const file=form.elements.namedItem(inputName)?.files?.[0];if(!file)return null;
          const path=kind+"/"+Date.now()+"-"+Math.random().toString(36).slice(2)+"-"+file.name.replace(/[^a-zA-Z0-9._-]/g,"_");
          const upload=await supabaseClient.storage.from("rseen-leadership").upload(path,file,{cacheControl:"3600",upsert:false,contentType:file.type});if(upload.error)throw upload.error;
          return supabaseClient.storage.from("rseen-leadership").getPublicUrl(path).data.publicUrl;
        };
        const [photo,secondPhoto,intro]=await Promise.all([uploadFile("photo_file","portraits"),uploadFile("second_photo_file","portraits"),uploadFile("intro_video_file","videos")]);
        if(photo)payload.photo_url=photo;else if(payload.profile_category==="excos"&&!payload.photo_url&&linkedStudent?.avatar_url)payload.photo_url=linkedStudent.avatar_url;
        if(secondPhoto)payload.second_photo_url=secondPhoto;if(intro)payload.intro_video_url=intro;
        payload.updated_by=session.user.id;payload.updated_at=new Date().toISOString();
        let result;
        if(editing){result=await supabaseClient.from("leadership_profiles").update(payload).eq("id",editing.id);}
        else{payload.created_by=session.user.id;result=await supabaseClient.from("leadership_profiles").insert(payload);}
        if(result.error)throw result.error;
        status.textContent=editing?"Leader profile updated.":"Leader profile added.";
        form.hidden=true;editing=null;await loadList();await renderLeadershipCouncil();
      }catch(error){status.textContent="Could not save: "+(error.message||"Please try again.");}
      finally{save.disabled=false;}
    };
    if(mode==="add")buildForm();else await loadList();
  }


  function renderMonthlyMarkingGuide(portal) {
    const section=document.createElement("section");
    section.className="admin-record-card monthly-marking-guide";
    const heading=document.createElement("h3");
    heading.textContent=portal==="admin"?"Official Assessment Rules & Marking Framework":"RSEEN Assessment Rules";
    const intro=document.createElement("p");
    intro.textContent="Every student selects exactly 8 approved subjects. The final monthly grade is calculated from examinations, tests and assignments. Courses contribute to the final score alongside assignments, tests and examinations.";
    const weights=document.createElement("div");weights.className="monthly-marking-grid";
    [
      ["Tests","8 tests · 20 questions each · 12 minutes each","25%"],
      ["Examinations","8 examinations · 40 questions each · 30 minutes each","70%"],
      ["Courses","8 learning activities","5%"]
    ].forEach(([name,count,weight])=>{
      const card=document.createElement("article");card.className="overview-stat-card";
      const title=document.createElement("strong");title.textContent=name;
      const detail=document.createElement("p");detail.textContent=count;
      const value=document.createElement("strong");value.textContent=weight;
      card.append(title,detail,value);weights.append(card);
    });
    const formula=document.createElement("p");
    formula.innerHTML="<strong>Official calculation:</strong> (Test average × 0.25) + (Examination average × 0.70) + (Course average × 0.05).";
    const example=document.createElement("p");
    example.innerHTML="<strong>Example:</strong> 75% test, 90% examination and 100% course produce 18.75 + 63 + 5 = <strong>86.75% overall</strong>.";
    const bands=document.createElement("ul");
    [
      "0–45%: Poor Bronze","46–55%: Super Bronze","56–65%: Mini Silver","66–79%: Super Silver",
      "80–85%: Mini Gold","86–90%: Gold","91–94%: Super Gold","95–100%: Pro Gold"
    ].forEach(label=>{const li=document.createElement("li");li.textContent=label;bands.append(li);});
    const rules=document.createElement("ul");
    [
      "Monthly session opens on the 1st and closes on the 20th, unless an authorised extension is published.",
      "Objective questions are automatically marked against protected answer keys.",
      "Theory and other manually assessed responses require an examiner, a marking scheme, marks awarded and feedback.",
      "Results remain provisional until all required marking and review checks are complete.",
      portal==="admin" ? "Finalised results and internal rankings use the weighted score out of 100. Corrections require an authorised, documented review." : "Finalised results are official and read-only. If you believe there is an error, submit a formal Result Appeal for administrator review."
    ].forEach(t=>{const li=document.createElement("li");li.textContent=t;rules.append(li);});
    const note=document.createElement("p");note.className="panel-guidance-tip";
    note.textContent="Current grading for new monthly results: Examination 70%, Test 25%, Course 5%. Earlier published results retain their original grading calculation. Unsubmitted tests and examinations receive zero when the monthly session closes.";
    section.append(heading,intro,weights,formula,example);
    const gradeHeading=document.createElement("h4");gradeHeading.textContent="Official RSEEN grade bands";
    section.append(gradeHeading,bands,rules,note);panelContent.append(section);
  }

  async function renderAssessmentControlCentre() {
    // Keep the Assessment Management Centre focused on the existing question-bank tools.
    panelContent.innerHTML="";
    renderMonthlyMarkingGuide("admin");
    const control=document.createElement("section");control.className="admin-record-card";
    const title=document.createElement("h3");title.textContent="Assessment Session Control";
    const help=document.createElement("p");help.textContent="Use this control to end all published tests and examinations that have not already ended. Students currently taking an assessment will be prompted to submit their saved answers, and new attempts will be blocked.";
    const status=document.createElement("p");status.setAttribute("role","status");status.textContent="Checking active assessments…";
    const endAll=document.createElement("button");endAll.type="button";endAll.className="btn btn-primary";endAll.textContent="End All Tests & Examinations";endAll.disabled=true;
    control.append(title,help,endAll,status);panelContent.append(control);
    const live=await supabaseClient.from("academic_activities").select("id,title,activity_type,admin_ended_at").eq("is_published",true).in("activity_type",["test","examination"]).is("admin_ended_at",null).limit(500);
    if(live.error){status.textContent="Could not check assessments: "+live.error.message;return;}
    const active=live.data||[];
    const tests=active.filter(a=>a.activity_type==="test").length;
    const exams=active.filter(a=>a.activity_type==="examination").length;
    status.textContent=active.length+" active published activities: "+tests+" test(s), "+exams+" examination(s).";
    if(!active.length){status.textContent="There are currently no published tests or examinations available to end. The button will become active when activities are published.";return;}
    endAll.disabled=false;
    endAll.onclick=async()=>{
      if(!window.confirm("End ALL "+active.length+" active published activities now? This includes "+assignments+" assignment(s), "+tests+" test(s) and "+exams+" examination(s), for every student. Students currently working on them will be prompted to submit their saved answers. This cannot be undone."))return;
      endAll.disabled=true;endAll.textContent="Ending all assessments…";status.textContent="Ending all active assignments, tests and examinations…";
      const results=await Promise.all(active.map(activity=>supabaseClient.rpc("admin_end_rseen_assessment",{p_activity_id:activity.id})));
      const failed=results.filter(result=>result.error);
      const ended=results.length-failed.length;
      status.textContent=ended+" of "+results.length+" assessment(s) ended."+(failed.length?" "+failed.length+" could not be ended: "+failed.map(x=>x.error.message).join("; "):" All active assignments, tests and examinations have been ended.");
      endAll.textContent=failed.length?"End Remaining Assessments":"All Assessments Ended";
      if(failed.length){endAll.disabled=false;endAll.onclick=()=>renderAssessmentControlCentre();}
    };
  }

  async function renderAcademicCalendar(portal) {
    panelContent.innerHTML="";
    const isAdmin=portal==="admin";
    const section=document.createElement("section");section.className="admin-record-card";
    const h=document.createElement("h3");h.textContent=isAdmin?"Academic Calendar & Session Management":"RSEEN Academic Calendar";
    const p=document.createElement("p");p.textContent=isAdmin?"Create and maintain monthly sessions. Keep the 1st–20th cycle clear, publish any approved extension, and avoid overlapping active sessions.":"View the published academic sessions and their official opening and closing dates.";
    section.append(h,p);panelContent.append(section);
    if(isAdmin){
      const form=document.createElement("form");form.className="auth-form";
      const field=(label,type,required=true)=>{const wrap=document.createElement("label");wrap.className="form-field";wrap.textContent=label;const input=document.createElement("input");input.type=type;input.required=required;wrap.append(input);form.append(wrap);return input;};
      const code=field("Session code","text"),title=field("Session title","text"),start=field("Opening date","date"),end=field("Closing date","date"),fee=field("Monthly fee (₦)","number");
      fee.min="0";fee.value="500";
      const statusWrap=document.createElement("label");statusWrap.className="form-field";statusWrap.textContent="Publication status";
      const state=document.createElement("select");["draft","published","active","closed","archived"].forEach(v=>{const o=document.createElement("option");o.value=v;o.textContent=v;state.append(o);});statusWrap.append(state);form.append(statusWrap);
      const save=document.createElement("button");save.type="submit";save.className="btn btn-primary";save.textContent="Create monthly session";
      const message=document.createElement("p");message.setAttribute("role","status");form.append(save,message);section.append(form);
      form.onsubmit=async e=>{
        e.preventDefault();
        if(end.value<start.value){message.textContent="Closing date cannot be before the opening date.";return;}
        save.disabled=true;message.textContent="Saving session…";
        const result=await supabaseClient.rpc("admin_set_rseen_monthly_session",{p_session_id:null,p_session_code:code.value.trim(),p_title:title.value.trim(),p_starts_on:start.value,p_ends_on:end.value,p_monthly_fee_ngn:Number(fee.value),p_status:state.value});
        if(result.error){message.textContent="Session was not saved: "+result.error.message;save.disabled=false;return;}
        message.textContent="Monthly session created successfully.";form.reset();fee.value="500";await loadRows();save.disabled=false;
      };
    }
    const list=document.createElement("div");list.className="admin-results-queue";section.append(list);
    async function loadRows(){
      list.textContent="Loading sessions…";
      let query=supabaseClient.from("monthly_sessions").select("id,session_code,title,starts_on,ends_on,monthly_fee_ngn,status,created_at").order("starts_on",{ascending:false}).limit(60);
      if(!isAdmin)query=query.in("status",["published","active"]);
      const res=await query;
      if(res.error){list.textContent="Calendar could not load: "+res.error.message;return;}
      list.innerHTML="";
      if(!(res.data||[]).length){list.textContent="No published academic sessions are available yet.";return;}
      res.data.forEach(row=>{
        const card=document.createElement("article");card.className="admin-record-card";
        const title=document.createElement("h4");title.textContent=row.title||row.session_code;
        const dates=document.createElement("p");dates.textContent="Opens "+row.starts_on+" · Closes "+row.ends_on;
        const meta=document.createElement("p");meta.textContent="₦"+Number(row.monthly_fee_ngn||500).toLocaleString("en-NG")+" monthly · "+String(row.status).toUpperCase();
        card.append(title,dates,meta);
        if(isAdmin){
          const edit=document.createElement("button");edit.type="button";edit.className="btn btn-secondary";edit.textContent="Edit session";
          edit.onclick=()=>{
            const form=section.querySelector("form");if(!form)return;
            const controls=form.querySelectorAll("input,select");
            controls[0].value=row.session_code||"";controls[1].value=row.title||"";controls[2].value=row.starts_on;controls[3].value=row.ends_on;controls[4].value=String(row.monthly_fee_ngn||500);controls[5].value=row.status;
            form.dataset.editId=row.id;form.querySelector('button[type="submit"]').textContent="Save session changes";form.scrollIntoView({behavior:"smooth",block:"start"});
          };
          card.append(edit);
        }
        list.append(card);
      });
    }
    if(isAdmin){
      const form=section.querySelector("form");
      form.addEventListener("submit",()=>{});
      const original=form.onsubmit;
      form.onsubmit=async e=>{
        e.preventDefault();
        if(end.value<start.value){form.querySelector('[role="status"]').textContent="Closing date cannot be before the opening date.";return;}
        const button=form.querySelector('button[type="submit"]'),message=form.querySelector('[role="status"]');
        button.disabled=true;message.textContent="Saving session…";
        const result=await supabaseClient.rpc("admin_set_rseen_monthly_session",{p_session_id:form.dataset.editId||null,p_session_code:code.value.trim(),p_title:title.value.trim(),p_starts_on:start.value,p_ends_on:end.value,p_monthly_fee_ngn:Number(fee.value),p_status:state.value});
        if(result.error){message.textContent="Session was not saved: "+result.error.message;button.disabled=false;return;}
        delete form.dataset.editId;button.textContent="Create monthly session";message.textContent="Session saved.";form.reset();fee.value="500";await loadRows();button.disabled=false;
      };
    }
    await loadRows();
  }

  async function renderResultAppeals(portal) {
    panelContent.innerHTML="";
    const isAdmin=portal==="admin";
    const heading=document.createElement("h3");heading.textContent=isAdmin?"Result Appeals & Academic Review":"Request a Result Review";
    const intro=document.createElement("p");intro.textContent=isAdmin?"Review each appeal fairly, check the original assessment and marking records, record the decision and explain it to the student. Do not change marks without checking the approved marking scheme.":"You can request a review of a finalized monthly result if you believe there is a marking or calculation error. Explain the issue clearly. Submitting an appeal does not automatically change your score.";
    panelContent.append(heading,intro);
    if(!isAdmin){
      const auth=await supabaseClient.auth.getSession(),user=auth.data.session?.user;
      if(!user){renderMessage("Sign in to request a result review.");return;}
      const results=await supabaseClient.from("student_results").select("id,session_id,overall_percent,finalized").eq("student_id",user.id).eq("finalized",true).order("finalized_at",{ascending:false});
      if(results.error){renderMessage("Your finalized results could not load: "+results.error.message);return;}
      const form=document.createElement("form");form.className="auth-form admin-record-card";
      const resultLabel=document.createElement("label");resultLabel.className="form-field";resultLabel.textContent="Finalized result";
      const resultSelect=document.createElement("select");resultSelect.required=true;
      const placeholder=document.createElement("option");placeholder.value="";placeholder.textContent="Choose a result";resultSelect.append(placeholder);
      const sessionIds=[...new Set((results.data||[]).map(r=>r.session_id))];
      const sessionsRes=sessionIds.length?await supabaseClient.from("monthly_sessions").select("id,title").in("id",sessionIds):{data:[],error:null};
      if(sessionsRes.error){renderMessage("Session labels could not load: "+sessionsRes.error.message);return;}
      const sessionMap=new Map((sessionsRes.data||[]).map(x=>[x.id,x.title]));
      (results.data||[]).forEach(r=>{const o=document.createElement("option");o.value=r.id;o.dataset.session=r.session_id;o.textContent=(sessionMap.get(r.session_id)||"Monthly session")+" · "+Number(r.overall_percent||0).toFixed(2)+"%";resultSelect.append(o);});
      resultLabel.append(resultSelect);
      const categoryLabel=document.createElement("label");categoryLabel.className="form-field";categoryLabel.textContent="Appeal category";
      const category=document.createElement("select");category.required=true;
      [["score_error","Incorrect score"],["missing_mark","Missing mark"],["marking_rubric","Marking scheme concern"],["wrong_result","Incorrect result"],["technical_issue","Technical issue"],["other","Other"]].forEach(([v,t])=>{const o=document.createElement("option");o.value=v;o.textContent=t;category.append(o);});categoryLabel.append(category);
      const subjectLabel=document.createElement("label");subjectLabel.className="form-field";subjectLabel.textContent="Subject or assessment (if applicable)";
      const subject=document.createElement("input");subject.maxLength=160;subject.value="Overall monthly result";subjectLabel.append(subject);
      const reasonLabel=document.createElement("label");reasonLabel.className="form-field";reasonLabel.textContent="Explain why you are requesting a review (minimum 20 characters)";
      const reason=document.createElement("textarea");reason.required=true;reason.minLength=20;reason.maxLength=5000;reason.rows=5;reasonLabel.append(reason);
      const submit=document.createElement("button");submit.type="submit";submit.className="btn btn-primary";submit.textContent="Submit appeal";
      const message=document.createElement("p");message.setAttribute("role","status");
      form.append(resultLabel,categoryLabel,subjectLabel,reasonLabel,submit,message);panelContent.append(form);
      form.onsubmit=async e=>{
        e.preventDefault();const selected=resultSelect.selectedOptions[0];
        if(!selected?.value){message.textContent="Choose the finalized result you want reviewed.";return;}
        submit.disabled=true;message.textContent="Submitting appeal…";
        const saved=await supabaseClient.from("student_result_appeals").insert({student_id:user.id,result_id:selected.value,session_id:selected.dataset.session,category:category.value,subject:subject.value.trim()||"General result review",reason:reason.value.trim()});
        if(saved.error){message.textContent="Appeal was not submitted: "+saved.error.message;submit.disabled=false;return;}
        message.textContent="Your appeal has been submitted. You can track its status below.";form.reset();subject.value="Overall monthly result";await loadAppeals();submit.disabled=false;
      };
    }
    const list=document.createElement("div");list.className="admin-results-queue";panelContent.append(list);
    async function loadAppeals(){
      list.textContent="Loading appeal records…";
      let query=supabaseClient.from("student_result_appeals").select("id,student_id,result_id,session_id,category,subject,reason,status,admin_response,reviewed_by,reviewed_at,created_at").order("created_at",{ascending:false}).limit(200);
      if(!isAdmin){const user=(await supabaseClient.auth.getSession()).data.session?.user;if(!user)return;query=query.eq("student_id",user.id);}
      const res=await query;if(res.error){list.textContent="Appeals could not load: "+res.error.message;return;}
      list.innerHTML="";
      if(!(res.data||[]).length){list.textContent=isAdmin?"No student appeals have been submitted yet.":"You have not submitted any result appeals.";return;}
      const studentRes=isAdmin?await supabaseClient.rpc("admin_list_rseen_students"):{data:[],error:null};
      if(studentRes.error){list.textContent="Student details could not load: "+studentRes.error.message;return;}
      const studentMap=new Map((studentRes.data||[]).map(x=>[x.user_id,x]));
      res.data.forEach(row=>{
        const card=document.createElement("article");card.className="admin-record-card";
        const student=studentMap.get(row.student_id)||{};
        const title=document.createElement("h4");title.textContent=isAdmin?(student.full_name||student.email||"Student"):"Appeal · "+row.subject;
        const meta=document.createElement("p");meta.textContent=[row.category.replaceAll("_"," "),row.status.replaceAll("_"," "),new Date(row.created_at).toLocaleString()].join(" · ");
        const reason=document.createElement("p");reason.textContent=row.reason;
        card.append(title,meta,reason);
        if(isAdmin){
          const responseLabel=document.createElement("label");responseLabel.className="form-field";responseLabel.textContent="Decision / response";
          const response=document.createElement("textarea");response.rows=3;response.maxLength=4000;response.value=row.admin_response||"";responseLabel.append(response);
          const stateLabel=document.createElement("label");stateLabel.className="form-field";stateLabel.textContent="Review status";
          const state=document.createElement("select");["submitted","under_review","approved","rejected","closed"].forEach(v=>{const o=document.createElement("option");o.value=v;o.textContent=v.replaceAll("_"," ");state.append(o);});state.value=row.status;stateLabel.append(state);
          const save=document.createElement("button");save.type="button";save.className="btn btn-primary";save.textContent="Save review decision";
          const note=document.createElement("p");note.setAttribute("role","status");
          save.onclick=async()=>{
            if((state.value==="approved"||state.value==="rejected"||state.value==="closed")&&!response.value.trim()){note.textContent="Add a clear written explanation before completing this appeal.";return;}
            save.disabled=true;note.textContent="Saving review…";
            const user=(await supabaseClient.auth.getSession()).data.session?.user;
            const upd=await supabaseClient.from("student_result_appeals").update({status:state.value,admin_response:response.value.trim()||null,reviewed_by:user?.id||null,reviewed_at:new Date().toISOString(),updated_at:new Date().toISOString()}).eq("id",row.id);
            if(upd.error){note.textContent="Review was not saved: "+upd.error.message;save.disabled=false;return;}
            const notice=await supabaseClient.from("notifications").insert({recipient_id:row.student_id,title:"Your RSEEN result appeal was updated",message:"Your appeal for "+row.subject+" is now "+state.value.replaceAll("_"," ")+". Open Result Appeals & Academic Review to read the decision.",category:"results"});
            note.textContent=notice.error?"Review saved, but the student notification could not be sent: "+notice.error.message:"Review saved and the student has been notified.";
            save.disabled=false;
          };
          card.append(responseLabel,stateLabel,save,note);
        }else{
          const decision=document.createElement("p");decision.textContent=row.admin_response?"Administrator response: "+row.admin_response:"No decision has been recorded yet.";card.append(decision);
        }
        list.append(card);
      });
    }
    await loadAppeals();
  }

  async function renderAuditCentre() {
    panelContent.innerHTML = "";
    const heading = document.createElement("h3");
    heading.textContent = "System Activity & Audit Centre";
    const intro = document.createElement("p");
    intro.textContent = "A protected, read-only monitoring centre for administrator actions, important database changes and recorded security events. Private complaint text, passwords, student answers and payment account details are not displayed here.";

    const summary = document.createElement("div");
    summary.className = "admin-table-tools";
    summary.style.display = "grid";
    summary.style.gridTemplateColumns = "repeat(auto-fit,minmax(145px,1fr))";
    summary.style.gap = "10px";
    const makeMetric = (label) => {
      const card = document.createElement("article");
      card.className = "admin-record-card";
      card.style.margin = "0";
      const name = document.createElement("small"); name.textContent = label;
      const value = document.createElement("h3"); value.textContent = "—"; value.style.margin = "6px 0";
      card.append(name, value); summary.append(card);
      return value;
    };
    const totalMetric = makeMetric("Loaded events");
    const securityMetric = makeMetric("Security events");
    const urgentMetric = makeMetric("High / critical");
    const recentMetric = makeMetric("Events · last 24 hours");
    const actorMetric = makeMetric("Distinct actors");

    const controls = document.createElement("div");
    controls.className = "admin-table-tools";
    controls.style.display = "grid";
    controls.style.gridTemplateColumns = "repeat(auto-fit,minmax(150px,1fr))";
    controls.style.gap = "10px";
    const search = document.createElement("input");
    search.type = "search"; search.placeholder = "Search action, record, actor…"; search.setAttribute("aria-label","Search audit records");
    const kind = document.createElement("select");
    [["all","All event types"],["audit","Audit activity"],["security","Security events"]].forEach(([v,l]) => { const o=document.createElement("option");o.value=v;o.textContent=l;kind.append(o); });
    const severity = document.createElement("select");
    [["all","All severity levels"],["info","Info"],["low","Low"],["medium","Medium"],["high","High"],["critical","Critical"]].forEach(([v,l]) => { const o=document.createElement("option");o.value=v;o.textContent=l;severity.append(o); });
    const period = document.createElement("select");
    [["all","Any time"],["24","Last 24 hours"],["7","Last 7 days"],["30","Last 30 days"]].forEach(([v,l]) => { const o=document.createElement("option");o.value=v;o.textContent=l;period.append(o); });
    const refresh = document.createElement("button"); refresh.type="button"; refresh.className="btn btn-secondary"; refresh.textContent="↻ Refresh";
    const exportBtn = document.createElement("button"); exportBtn.type="button"; exportBtn.className="btn btn-primary"; exportBtn.textContent="↓ Export CSV";
    controls.append(search,kind,severity,period,refresh,exportBtn);
    const status = document.createElement("p"); status.setAttribute("role","status"); status.setAttribute("aria-live","polite");
    const list = document.createElement("div"); list.className="admin-results-queue";
    panelContent.append(heading,intro,summary,controls,status,list);

    let records = [];
    let loadedAt = null;
    const safe = value => value == null || value === "" ? "—" : String(value);
    const csvCell = value => '"' + String(value ?? "").replace(/"/g,'""').replace(/[\r\n]+/g," ") + '"';
    function render() {
      list.innerHTML = "";
      const now = Date.now();
      const term = search.value.trim().toLowerCase();
      const type = kind.value, level = severity.value, days = period.value;
      const rows = records.filter(x => {
        const age = now - new Date(x.created_at).getTime();
        const haystack = [x.description,x.actor,x.severity,x.entity_type,x.entity_id,JSON.stringify(x.details||{})].join(" ").toLowerCase();
        return (type==="all"||x.event_kind===type) &&
          (level==="all"||String(x.severity||"info").toLowerCase()===level) &&
          (days==="all"||age<=Number(days)*86400000) && haystack.includes(term);
      });
      status.textContent = rows.length + " matching event(s) · " + records.length + " loaded · refreshed " + (loadedAt ? loadedAt.toLocaleTimeString() : "—") + ".";
      if (!rows.length) { list.textContent = "No events match these filters. Try widening the date range or clearing the search."; return; }
      rows.slice(0,300).forEach(x => {
        const card = document.createElement("article"); card.className="admin-record-card";
        const top = document.createElement("div"); top.style.display="flex";top.style.flexWrap="wrap";top.style.justifyContent="space-between";top.style.gap="8px";
        const title = document.createElement("h4"); title.textContent=(x.event_kind==="security"?"SECURITY":"AUDIT")+" · "+x.description;
        const pill = document.createElement("span"); pill.className="status-pill"; pill.textContent=safe(x.severity).toUpperCase();
        top.append(title,pill);
        const meta = document.createElement("p"); meta.textContent=new Date(x.created_at).toLocaleString()+" · Actor: "+safe(x.actor)+" · Record: "+safe(x.entity_id);
        const detailBtn = document.createElement("button"); detailBtn.type="button";detailBtn.className="btn btn-secondary";detailBtn.textContent="View event details";
        const detail = document.createElement("pre");detail.className="rseen-answer-preview";detail.hidden=true;detail.style.whiteSpace="pre-wrap";detail.textContent=JSON.stringify(x.details||{},null,2);
        detailBtn.addEventListener("click",()=>{detail.hidden=!detail.hidden;detailBtn.textContent=detail.hidden?"View event details":"Hide event details";});
        card.append(top,meta,detailBtn,detail);list.append(card);
      });
      if (rows.length > 300) { const more=document.createElement("p");more.textContent="Showing the latest 300 matching records. Use Export CSV to download all matching records loaded in this view.";list.append(more); }
    }
    async function load() {
      refresh.disabled=true; exportBtn.disabled=true; status.textContent="Loading protected audit and security records…";
      const [auditRes,securityRes] = await Promise.all([
        supabaseClient.from("audit_logs").select("id,actor_id,action,entity_type,entity_id,details,created_at").order("created_at",{ascending:false}).limit(1000),
        supabaseClient.from("security_events").select("id,user_id,event_type,severity,details,created_at").order("created_at",{ascending:false}).limit(1000)
      ]);
      if (auditRes.error || securityRes.error) {
        const err = auditRes.error || securityRes.error;
        status.textContent="Could not load protected records: "+err.message+". Confirm that this account has active administrator access.";
        refresh.disabled=false; return;
      }
      records = [
        ...(auditRes.data||[]).map(x=>({...x,event_kind:"audit",actor:x.actor_id,description:[x.action,x.entity_type,x.entity_id].filter(Boolean).join(" · "),severity:"info"})),
        ...(securityRes.data||[]).map(x=>({...x,event_kind:"security",actor:x.user_id,description:x.event_type,severity:String(x.severity||"info").toLowerCase(),entity_type:"security_event",entity_id:x.id}))
      ].sort((a,b)=>new Date(b.created_at)-new Date(a.created_at));
      loadedAt = new Date();
      const lastDay = Date.now()-86400000;
      totalMetric.textContent=String(records.length);
      securityMetric.textContent=String(records.filter(x=>x.event_kind==="security").length);
      urgentMetric.textContent=String(records.filter(x=>["high","critical"].includes(String(x.severity).toLowerCase())).length);
      recentMetric.textContent=String(records.filter(x=>new Date(x.created_at).getTime()>=lastDay).length);
      actorMetric.textContent=String(new Set(records.map(x=>x.actor).filter(Boolean)).size);
      refresh.disabled=false;exportBtn.disabled=false;render();
    }
    [search,kind,severity,period].forEach(el=>el.addEventListener(el===search?"input":"change",render));
    refresh.addEventListener("click",load);
    exportBtn.addEventListener("click",()=>{
      const now=Date.now(),term=search.value.trim().toLowerCase(),type=kind.value,level=severity.value,days=period.value;
      const rows=records.filter(x=>(type==="all"||x.event_kind===type)&&(level==="all"||String(x.severity||"info").toLowerCase()===level)&&(days==="all"||now-new Date(x.created_at).getTime()<=Number(days)*86400000)&&[x.description,x.actor,x.severity,x.entity_type,x.entity_id,JSON.stringify(x.details||{})].join(" ").toLowerCase().includes(term));
      const header=["timestamp","event_type","severity","actor_id","action_or_event","entity_type","entity_id","details_json"];
      const csv=[header,...rows.map(x=>[x.created_at,x.event_kind,x.severity,x.actor,x.description,x.entity_type,x.entity_id,JSON.stringify(x.details||{})])].map(row=>row.map(csvCell).join(",")).join("\r\n");
      const blob=new Blob([csv],{type:"text/csv;charset=utf-8"});
      const url=URL.createObjectURL(blob);const link=document.createElement("a");link.href=url;link.download="RSEEN-audit-export-"+new Date().toISOString().slice(0,10)+".csv";document.body.append(link);link.click();link.remove();URL.revokeObjectURL(url);
    });
    await load();
  }

  async function renderAdminActivitiesPanel(kind) {
    panelContent.innerHTML="<p>Loading activity setup…</p>";
    const sessions=await supabaseClient.from("monthly_sessions")
      .select("id,title,starts_on,ends_on,status")
      .order("starts_on",{ascending:false}).limit(36);
    if(sessions.error){renderMessage("Activity setup could not load monthly sessions: "+sessions.error.message);return;}
    panelContent.innerHTML="";
    const heading=document.createElement("h3");
    heading.textContent="Create and publish "+(kind==="all"?"monthly":kind)+" activities";
    const note=document.createElement("p");
    note.textContent="Create activities only for subject offerings belonging to the selected monthly session. Tests are fixed at 12 minutes and examinations at 30 minutes.";
    panelContent.append(heading,note);
    const form=document.createElement("form");form.className="auth-form";
    const field=(label,type,required=true)=>{
      const wrap=document.createElement("label");wrap.className="form-field";wrap.textContent=label;
      const input=document.createElement(type==="textarea"?"textarea":type==="select"?"select":"input");
      if(type!=="textarea"&&type!=="select")input.type=type;
      input.required=required;wrap.append(input);form.append(wrap);return input;
    };
    const sessionSelect=field("Monthly session","select");
    const sessionPlaceholder=document.createElement("option");sessionPlaceholder.value="";sessionPlaceholder.textContent="Select monthly session";sessionSelect.append(sessionPlaceholder);
    (sessions.data||[]).forEach(s=>{const o=document.createElement("option");o.value=s.id;o.textContent=(s.title||"Monthly session")+" · "+s.status+" · closes "+s.ends_on;sessionSelect.append(o);});
    const offeringSelect=field("Class and subject offering","select");
    const offeringPlaceholder=document.createElement("option");offeringPlaceholder.value="";offeringPlaceholder.textContent="Select a session first";offeringSelect.append(offeringPlaceholder);
    const typeWrap=document.createElement("label");typeWrap.className="form-field";typeWrap.textContent="Activity type";
    const typeSelect=document.createElement("select");typeWrap.append(typeSelect);form.append(typeWrap);
    (kind==="all"?["assignment","test","examination","course"]:[kind]).forEach(value=>{const o=document.createElement("option");o.value=value;o.textContent=value.charAt(0).toUpperCase()+value.slice(1);typeSelect.append(o);});
    const titleInput=field("Activity title","text");titleInput.maxLength=180;titleInput.placeholder="e.g. Monthly "+kind;
    const instructions=field("Instructions / task / course content","textarea",false);instructions.rows=5;
    const max=field("Maximum marks","number");max.min="1";max.max="1000";max.value="100";
    const duration=field("Time limit in minutes","number",false);duration.min="1";
    const setFixedDuration=()=>{
      const fixed=typeSelect.value==="examination"?30:typeSelect.value==="test"?12:null;
      if(fixed!==null){duration.value=String(fixed);duration.readOnly=true;duration.required=true;}
      else{duration.readOnly=false;duration.required=false;if(duration.value==="30"||duration.value==="12")duration.value="";}
    };
    typeSelect.addEventListener("change",setFixedDuration);setFixedDuration();
    const available=field("Available from (optional)","datetime-local",false);
    const due=field("Deadline (optional)","datetime-local",false);
    const publishedWrap=document.createElement("label");publishedWrap.className="form-field";
    const published=document.createElement("input");published.type="checkbox";
    publishedWrap.append(published,document.createTextNode(" Publish immediately"));form.append(publishedWrap);
    const save=document.createElement("button");save.type="submit";save.className="btn btn-primary";save.textContent="Save activity";
    const status=document.createElement("p");status.setAttribute("role","status");status.setAttribute("aria-live","polite");
    form.append(save,status);panelContent.append(form);
    const listHeading=document.createElement("h3");listHeading.textContent="Activities already created";panelContent.append(listHeading);
    const list=document.createElement("div");list.className="admin-results-queue";panelContent.append(list);
    if(!(sessions.data||[]).length){sessionSelect.disabled=true;offeringSelect.disabled=true;save.disabled=true;list.textContent="Create a monthly session before adding activities.";return;}
    async function loadOfferings(){
      offeringSelect.innerHTML="";
      const placeholder=document.createElement("option");placeholder.value="";placeholder.textContent="Choose a class and subject";offeringSelect.append(placeholder);
      if(!sessionSelect.value){offeringSelect.disabled=true;save.disabled=true;return;}
      offeringSelect.disabled=true;
      const response=await supabaseClient.from("subject_offerings")
        .select("id,class_level,department,subjects(name)")
        .eq("session_id",sessionSelect.value).eq("is_active",true).limit(1000);
      if(response.error){status.textContent="Could not load subjects for this session: "+response.error.message;save.disabled=true;return;}
      (response.data||[]).forEach(x=>{
        const o=document.createElement("option");o.value=x.id;
        o.textContent=x.class_level+(x.department?" · "+x.department:"")+" · "+(x.subjects?.name||"Subject");
        offeringSelect.append(o);
      });
      offeringSelect.disabled=!(response.data||[]).length;
      save.disabled=!(response.data||[]).length;
      if(!(response.data||[]).length)status.textContent="No active subject offerings exist for this session. Add the subject offerings first.";
      else status.textContent="";
    }
    async function loadList(){
      list.innerHTML="";
      if(!sessionSelect.value){list.textContent="Select a monthly session to view its activities.";return;}
      list.textContent="Loading activities…";
      const rows=await supabaseClient.from("academic_activities")
        .select("id,title,is_published,max_score,subject_offering_id,subject_offerings(class_level,department,subjects(name))")
        .eq("session_id",sessionSelect.value).eq("activity_type",typeSelect.value)
        .order("created_at",{ascending:false}).limit(200);
      if(rows.error){list.textContent="Could not load activities: "+rows.error.message;return;}
      list.innerHTML="";
      if(!rows.data?.length){list.textContent="No "+typeSelect.value+" activities have been created for this session yet.";return;}
      rows.data.forEach(row=>{
        const card=document.createElement("article");card.className="admin-record-card";
        const name=document.createElement("strong");name.textContent=row.title;
        const meta=document.createElement("p");
        meta.textContent=(row.subject_offerings?.class_level||"Class")+" · "+(row.subject_offerings?.subjects?.name||"Subject")+" · Max "+row.max_score+" · "+(row.is_published?"Published":"Draft");
        const toggle=document.createElement("button");toggle.type="button";toggle.className="btn btn-secondary";toggle.textContent=row.is_published?"Unpublish":"Publish";
        toggle.onclick=async()=>{
          toggle.disabled=true;
          const update=await supabaseClient.from("academic_activities").update({is_published:!row.is_published}).eq("id",row.id);
          if(update.error){meta.textContent="Update failed: "+update.error.message;toggle.disabled=false;}
          else{status.textContent="Activity publication status updated.";await loadList();}
        };
        card.append(name,meta,toggle);list.append(card);
      });
    }
    form.onsubmit=async event=>{
      event.preventDefault();
      if(!sessionSelect.value||!offeringSelect.value){status.textContent="Choose a monthly session and a subject offering from that same session.";return;}
      const maxValue=Number(max.value);
      if(!Number.isFinite(maxValue)||maxValue<=0){status.textContent="Enter a valid maximum mark.";return;}
      if(available.value&&due.value&&new Date(due.value)<=new Date(available.value)){status.textContent="The deadline must be later than the availability date.";return;}
      save.disabled=true;status.textContent="Saving activity…";
      try{
        const auth=await supabaseClient.auth.getSession();const user=auth.data.session?.user;
        if(!user)throw new Error("Your administrator session has expired. Sign in again.");
        const payload={
          session_id:sessionSelect.value,subject_offering_id:offeringSelect.value,
          activity_type:typeSelect.value,title:titleInput.value.trim(),
          instructions:instructions.value.trim()||null,max_score:maxValue,
          duration_minutes:typeSelect.value==="examination"?30:typeSelect.value==="test"?12:(duration.value?Number(duration.value):null),
          available_from:available.value?new Date(available.value).toISOString():null,
          due_at:due.value?new Date(due.value).toISOString():null,
          is_published:published.checked,created_by:user.id
        };
        const result=await supabaseClient.from("academic_activities").insert(payload);
        if(result.error)throw result.error;
        status.textContent="Activity saved successfully.";
        form.reset();max.value="100";setFixedDuration();await loadOfferings();await loadList();
      }catch(error){status.textContent="Activity not saved: "+(error.message||"Please try again.");}
      finally{save.disabled=!offeringSelect.value||offeringSelect.disabled;}
    };
    sessionSelect.onchange=async()=>{await loadOfferings();await loadList();};
    typeSelect.onchange=loadList;
    await loadOfferings();await loadList();
  }

  async function renderAdminResultsPanel() {
    panelContent.innerHTML="<p>Loading student performance review…</p>";
    const sessions=await supabaseClient.from("monthly_sessions").select("id,title,starts_on,ends_on,status").order("starts_on",{ascending:false}).limit(24);
    if(sessions.error){renderMessage("Unable to load monthly sessions: "+sessions.error.message);return;}
    panelContent.innerHTML="";
    const heading=document.createElement("h3");heading.textContent="Student Results & Academic Review";panelContent.append(heading);
    const intro=document.createElement("p");intro.textContent="Review each student before publishing. You can publish one student's result or publish all eligible students for the selected month. Results are locked after publication.";panelContent.append(intro);
    if(!sessions.data?.length){panelContent.append(document.createTextNode("No monthly sessions are available."));return;}
    const select=document.createElement("select");select.className="form-control";
    sessions.data.forEach(session=>{const option=document.createElement("option");option.value=session.id;option.textContent=session.title+" · "+session.status;select.append(option);});
    const publishAll=document.createElement("button");publishAll.type="button";publishAll.className="btn btn-primary";publishAll.textContent="Publish All Eligible Students";
    const refresh=document.createElement("button");refresh.type="button";refresh.className="btn btn-secondary";refresh.textContent="Refresh";
    const controls=document.createElement("div");controls.className="admin-action-row";controls.append(refresh,publishAll);
    const status=document.createElement("p");status.setAttribute("role","status");
    const queueTitle=document.createElement("h4");queueTitle.textContent="Student review queue";
    const list=document.createElement("div");list.className="admin-results-queue";
    const publishedTitle=document.createElement("h4");publishedTitle.textContent="Published results";
    const publishedList=document.createElement("div");publishedList.className="admin-results-queue";
    panelContent.append(select,controls,status,queueTitle,list,publishedTitle,publishedList);
    addRseenListSearch(list,"Search review queue by full name or student ID…");
    addRseenListSearch(publishedList,"Search published results by full name or student ID…");

    function node(tag,cls,txt){const el=document.createElement(tag);if(cls)el.className=cls;if(txt!==undefined)el.textContent=txt;return el;}
    function metric(parent,label,value,weight){
      const tile=node("div","admin-record-card");
      tile.append(node("strong","",label),node("p","",value===null?"Not ready":Number(value).toFixed(2)+"% · weight "+weight+"%"));
      parent.append(tile);
    }
    function categoryPreview(details,includeMissingAsZero=false){
      const groups={assignment:[],test:[],examination:[],course:[]};
      details.forEach(item=>{
        const type=item.activity.activity_type;
        const sub=item.submission;
        const accepted=sub&&sub.score!==null&&sub.score!==undefined&&
          (sub.status==="graded"||((type==="test"||type==="examination")&&sub.status==="submitted"));
        if(groups[type]&&Number(item.activity.max_score)>0){
          if(accepted)groups[type].push(Number(sub.score)/Number(item.activity.max_score)*100);
          else if(includeMissingAsZero)groups[type].push(0);
        }
      });
      const avg=arr=>arr.length?arr.reduce((a,b)=>a+b,0)/arr.length:null;
      // Courses contribute the fixed 5% automatically to every student's score.
      return {test:avg(groups.test),examination:avg(groups.examination),course:100,groups};
    }
    function ratingFor(value){
      if(value>=95)return "Pro Gold";if(value>=91)return "Super Gold";if(value>=86)return "Gold";
      if(value>=80)return "Mini Gold";if(value>=66)return "Super Silver";if(value>=56)return "Mini Silver";
      if(value>=46)return "Super Bronze";return "Poor Bronze";
    }
    async function loadResults(){
      list.innerHTML="<p>Loading student queue…</p>";publishedList.innerHTML="<p>Loading published results…</p>";
      const sessionId=select.value;
      const sessionInfo=await supabaseClient.from("monthly_sessions").select("ends_on").eq("id",sessionId).maybeSingle();
      const todayLocal=new Date();todayLocal.setHours(0,0,0,0);
      const sessionClosed=!sessionInfo.error&&sessionInfo.data?.ends_on&&new Date(sessionInfo.data.ends_on+"T00:00:00")<todayLocal;
      const selections=await supabaseClient.from("subject_selections").select("student_id").eq("session_id",sessionId);
      if(selections.error){list.textContent="Unable to load selected students: "+selections.error.message;return;}
      const ids=[...new Set((selections.data||[]).map(x=>x.student_id))];
      const resultResponse=await supabaseClient.from("student_results").select("id,student_id,assignment_percent,test_percent,examination_percent,course_percent,overall_percent,grading_scheme,position,level_position,rating_band,finalized_at").eq("session_id",sessionId).eq("finalized",true).limit(1000);
      if(resultResponse.error){list.textContent="Unable to load published results: "+resultResponse.error.message;return;}
      const publishedRows=resultResponse.data||[];
      const allIds=[...new Set([...ids,...publishedRows.map(x=>x.student_id)])];
      const [profiles,students]=allIds.length?await Promise.all([
        supabaseClient.from("profiles").select("id,full_name").in("id",allIds),
        supabaseClient.from("student_profiles").select("user_id,class_level,department,student_code,country_of_study").in("user_id",allIds)
      ]):[{data:[],error:null},{data:[],error:null}];
      if(profiles.error||students.error){list.textContent="Unable to load student identities. "+(profiles.error?.message||students.error?.message||"");return;}
      const profileMap=new Map((profiles.data||[]).map(x=>[x.id,x]));
      const studentMap=new Map((students.data||[]).map(x=>[x.user_id,x]));
      const publishedMap=new Map(publishedRows.map(x=>[x.student_id,x]));
      list.innerHTML="";
      const count=node("p","",ids.length+" student(s) with subject selections · Open a student box to inspect their monthly work.");
      list.append(count);
      if(!ids.length)list.append(node("p","","No students have selected subjects for this monthly session."));
      for(const studentId of ids){
        const profile=profileMap.get(studentId)||{};
        const student=studentMap.get(studentId)||{};
        const finalRow=publishedMap.get(studentId);
        let queueRows=null,queuePreview=null,queuePendingCount=0,queueReviewError=null;
        if(!finalRow){
          try{
            queueRows=await getMonthlyActivityMarkRows(studentId,sessionId);
            queuePreview=categoryPreview(queueRows,sessionClosed);
            queuePendingCount=0;
          }catch(error){queueReviewError=error.message||"Review unavailable";}
        }
        const queueMissing=queuePreview?["test","examination"].filter(k=>queuePreview[k]===null):["test","examination"];
        const queueOverall=queuePreview&&queueMissing.length===0?Number((queuePreview.test*.25+queuePreview.examination*.70+queuePreview.course*.05).toFixed(2)):null;
        const card=node("section","admin-record-card admin-result-student-card");
        const toggle=node("button","admin-result-student-toggle");
        toggle.type="button";toggle.setAttribute("aria-expanded","false");
        const identity=node("span","admin-result-student-identity");
        identity.append(node("strong","",profile.full_name||"Student"));
        identity.append(node("small","",(student.class_level||"Class not set")+" · RSEEN code: "+(student.student_code||"Not recorded")+(student.country_of_study?" · "+student.country_of_study:"")));
        const summary=node("span","admin-result-student-summary");
        summary.append(node("strong","",finalRow?"Overall: "+Number(finalRow.overall_percent||0).toFixed(2)+"%":queueOverall!==null?"Overall: "+queueOverall.toFixed(2)+"%":"Overall: Pending"));
        summary.append(node("small","",finalRow?"Published & locked":queueReviewError?"Review data unavailable":queuePendingCount?"Preview · "+queuePendingCount+" mark(s) pending":queueMissing.length?"Awaiting complete scores":"Preview · Awaiting publication"));
        const cue=node("span","admin-result-open-cue","Review performance ▾");
        toggle.append(identity,summary,cue);
        const detail=node("div","admin-result-student-detail");detail.hidden=true;
        toggle.onclick=()=>{detail.hidden=!detail.hidden;toggle.setAttribute("aria-expanded",String(!detail.hidden));cue.textContent=detail.hidden?"Review performance ▾":"Close review ▴";};
        card.append(toggle,detail);list.append(card);
        if(finalRow){
          detail.append(node("h4","","Official published performance"));
          detail.append(node("p","admin-result-level","Academic performance level: "+(finalRow.rating_band||"Not assigned")));
          const grid=node("div","student-result-categories");
          if(finalRow.grading_scheme!=="tests-25-examinations-70-courses-5")metric(grid,"Assignments",finalRow.assignment_percent,15);
          metric(grid,"Tests",finalRow.test_percent,finalRow.grading_scheme==="tests-25-examinations-70-courses-5"?25:20);
          metric(grid,"Examinations",finalRow.examination_percent,finalRow.grading_scheme==="tests-25-examinations-70-courses-5"?70:60);metric(grid,"Courses",finalRow.course_percent,5);
          detail.append(grid,node("p","","Overall: "+Number(finalRow.overall_percent||0).toFixed(2)+"% · Overall position: "+(finalRow.position?"#"+finalRow.position:"—")+" · Class position: "+(finalRow.level_position?"#"+finalRow.level_position:"—")));
          detail.append(node("small","admin-result-lock-note","Published and locked · "+(finalRow.finalized_at?new Date(finalRow.finalized_at).toLocaleString():"date unavailable")));
          continue;
        }
        detail.append(node("h4","","Monthly assessment review"));
        detail.append(node("p","","Class: "+(student.class_level||"Not set")+" · RSEEN code: "+(student.student_code||"Not recorded")));
        const reviewStatus=node("p","admin-result-level","Loading submitted activities…");detail.append(reviewStatus);
        const metrics=node("div","student-result-categories");detail.append(metrics);
        const calculation=node("section","admin-result-calculation");detail.append(calculation);

        const publishOne=node("button","btn btn-primary","Publish This Student's Result");publishOne.type="button";publishOne.disabled=true;
        const publishMessage=node("small","","");publishMessage.setAttribute("role","status");
        const publishActions=node("div","admin-action-row");publishActions.append(publishOne,publishMessage);detail.append(publishActions);
        try{
          const rows=queueRows||await getMonthlyActivityMarkRows(studentId,sessionId);
          const preview=categoryPreview(rows,sessionClosed);
          const missing=["test","examination"].filter(k=>preview[k]===null);
          const overall=missing.length===0?Number((preview.test*.25+preview.examination*.70+preview.course*.05).toFixed(2)):null;
          metrics.innerHTML="";
          metric(metrics,"Tests",preview.test,25);metric(metrics,"Examinations",preview.examination,70);metric(metrics,"Courses",preview.course,5);
          calculation.innerHTML="";
          calculation.append(node("strong","","Overall percentage preview"));
          calculation.append(node("p","",overall===null?"Not ready — submit and automatically score all required tests and examinations.":"25% tests + 70% examinations + 5% courses"));
          calculation.append(node("div","admin-result-overall",""));
          const overallLine=calculation.lastChild;overallLine.append(node("span","","Preview score"),node("strong","",overall===null?"—":overall.toFixed(2)+"% · "+ratingFor(overall)));
          const typeLabels={assignment:"Assignments",test:"Tests",examination:"Examinations",course:"Courses"};
          const ready=missing.length===0&&overall!==null;
          reviewStatus.textContent=ready?"Review complete. Tests and examinations are scored. The 5% course contribution is automatically applied.":"Not ready: "+(missing.length?"Missing scored category: "+missing.map(k=>typeLabels[k]).join(", ")+".":"");
          publishOne.disabled=!ready;
          publishOne.onclick=async()=>{
            if(!window.confirm("Publish and permanently lock "+(profile.full_name||"this student's")+" result at "+overall.toFixed(2)+"%?"))return;
            publishOne.disabled=true;publishMessage.textContent="Publishing and locking result…";
            const result=await supabaseClient.rpc("admin_publish_rseen_student_result",{p_session_id:sessionId,p_student_id:studentId});
            if(result.error){publishMessage.textContent="Not published: "+result.error.message;publishOne.disabled=false;return;}
            publishMessage.textContent="Result published and locked successfully.";await loadResults();
          };
        }catch(error){reviewStatus.textContent="Could not load this student's work: "+(error.message||"Please refresh.");}
      }
      publishedList.innerHTML="";
      if(!publishedRows.length){publishedList.append(node("p","","No results have been published for this session yet."));}
      else{
        publishedRows.sort((a,b)=>Number(b.overall_percent||0)-Number(a.overall_percent||0));
        publishedRows.forEach(row=>{
          const profile=profileMap.get(row.student_id)||{},student=studentMap.get(row.student_id)||{};
          const card=node("section","admin-record-card admin-result-student-card");
          card.append(node("strong","",profile.full_name||"Student"));
          card.append(node("p","",(student.class_level||"Class not set")+" · "+(student.student_code||"No RSEEN code")+" · "+Number(row.overall_percent||0).toFixed(2)+"% · "+(row.rating_band||"")));
          const actions=node("div","admin-action-row");
          const send=node("button","btn btn-primary","Send Results Notification");send.type="button";
          const sent=node("small","","");sent.setAttribute("role","status");
          send.onclick=async()=>{
            send.disabled=true;sent.textContent="Sending result notification…";
            const noticeTitle="Your RSEEN monthly result is ready";
            const noticeMessage="Your "+(sessions.data.find(x=>x.id===select.value)?.title||"monthly")+" result has been published. Open the Results panel in your Student Dashboard to view your full performance.";
            const existing=await supabaseClient.from("notifications").select("id").eq("recipient_id",row.student_id).eq("title",noticeTitle).eq("message",noticeMessage).limit(1);
            if(existing.error){sent.textContent="Could not check previous notification: "+existing.error.message;send.disabled=false;return;}
            if(existing.data?.length){sent.textContent="Already sent.";send.textContent="Sent";return;}
            const inserted=await supabaseClient.from("notifications").insert({recipient_id:row.student_id,title:noticeTitle,message:noticeMessage,category:"results"});
            if(inserted.error){sent.textContent="Not sent: "+inserted.error.message;send.disabled=false;return;}
            sent.textContent="Notification sent.";send.textContent="Sent";
          };
          const appeal=node("button","btn btn-secondary","Open Result Appeals & Academic Review");appeal.type="button";
          appeal.onclick=()=>selectPanel(PORTALS.admin.panels.find(p=>p.id==="result-appeals"));
          actions.append(send,sent,appeal);card.append(actions);
          publishedList.append(card);
        });
      }
      publishAll.disabled=!ids.some(id=>!publishedMap.has(id));
    }
    publishAll.onclick=async()=>{
      const session=sessions.data.find(x=>x.id===select.value);
      if(!window.confirm("Publish every eligible student for "+(session?.title||"this session")+"? Students with pending marks or incomplete categories will be skipped. Published results are permanent and locked."))return;
      publishAll.disabled=true;status.textContent="Publishing eligible student results…";
      const result=await supabaseClient.rpc("admin_finalize_rseen_monthly_results",{p_session_id:select.value});
      if(result.error){status.textContent="Bulk publication failed: "+result.error.message;publishAll.disabled=false;return;}
      status.textContent=(result.data?.results_finalised??0)+" result(s) published; "+(result.data?.students_skipped??0)+" student(s) skipped for review or incomplete work.";
      await loadResults();
    };
    refresh.onclick=loadResults;select.onchange=loadResults;
    await loadResults();
  }

  async function getMonthlyActivityMarkRows(studentId,sessionId){
    const selections=await supabaseClient.from("subject_selections").select("subject_offering_id").eq("student_id",studentId).eq("session_id",sessionId);
    if(selections.error)throw selections.error;
    const offeringIds=[...new Set((selections.data||[]).map(x=>x.subject_offering_id))];
    if(!offeringIds.length)return [];
    const [activities,assignmentSubjects]=await Promise.all([
      supabaseClient.from("academic_activities").select("id,title,activity_type,max_score,subject_offering_id").eq("session_id",sessionId).eq("is_published",true).in("subject_offering_id",offeringIds).limit(1000),
      supabaseClient.from("student_assignment_subjects").select("subject_offering_id").eq("student_id",studentId).eq("session_id",sessionId)
    ]);
    if(activities.error)throw activities.error;
    if(assignmentSubjects.error)throw assignmentSubjects.error;
    const allowedAssignments=new Set((assignmentSubjects.data||[]).map(x=>x.subject_offering_id));
    const filtered=(activities.data||[]).filter(x=>x.activity_type!=="assignment"||allowedAssignments.has(x.subject_offering_id));
    const ids=filtered.map(x=>x.id);
    const submissions=ids.length?await supabaseClient.from("activity_submissions").select("activity_id,score,status,submitted_at,graded_at,graded_by,examiner_feedback,response_text,attachment_url,answers").eq("student_id",studentId).in("activity_id",ids):{data:[],error:null};
    if(submissions.error)throw submissions.error;
    const map=new Map((submissions.data||[]).map(x=>[x.activity_id,x]));
    return filtered.map(x=>({activity:x,submission:map.get(x.id)||null}));
  }
  function exportMonthlyScoreCSV(row,studentLabel,details){
    const categories=row.grading_scheme==="tests-25-examinations-70-courses-5"?[["Tests",row.test_percent,25,Number(row.test_percent||0)*.25],["Examinations",row.examination_percent,70,Number(row.examination_percent||0)*.70],["Courses",row.course_percent,5,Number(row.course_percent||0)*.05]]:[["Assignments",row.assignment_percent,15,Number(row.assignment_percent||0)*.15],["Tests",row.test_percent,20,Number(row.test_percent||0)*.20],["Examinations",row.examination_percent,60,Number(row.examination_percent||0)*.60],["Courses",row.course_percent,5,Number(row.course_percent||0)*.05]];const data=[["Student",studentLabel],["Month",row.monthly_sessions?.title||row.session_title||""],["Final score",row.overall_percent],["Grade",row.rating_band||""],[],["Category","Average","Weight","Weighted points"],...categories,[],["Activity","Type","Score","Maximum","Status","Submitted","Feedback"],...details.map(x=>[x.activity.title,x.activity.activity_type,x.submission?.score??"",x.activity.max_score??"",x.submission?.status||"Not submitted",x.submission?.submitted_at||"",x.submission?.examiner_feedback||""])];
    const csv=data.map(x=>x.map(v=>'"'+String(v??"").replace(/"/g,'""')+'"').join(",")).join("\r\n");
    const url=URL.createObjectURL(new Blob(["\ufeff"+csv],{type:"text/csv;charset=utf-8"}));const a=document.createElement("a");a.href=url;a.download="RSEEN-Monthly-Score-"+String(studentLabel||"Student").replace(/[^a-z0-9_-]/gi,"-")+"-"+String(row.monthly_sessions?.title||"Month").replace(/[^a-z0-9_-]/gi,"-")+".csv";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  async function renderGeneralClassResultsPanel() {
    panelContent.innerHTML="<p>Loading your class results…</p>";
    const identity=await getStudentIdentity(),className=identity.student.class_level||"";
    if(!className){renderMessage("Your registered class is missing. Update your profile before viewing class results.");return;}
    if(!["JSS1","JSS2","JSS3"].includes(className.toUpperCase().replace(/\s+/g,""))){renderMessage("General Class Results is available for JSS1, JSS2 and JSS3 only.");return;}
    const sessions=await supabaseClient.from("monthly_sessions").select("id,title,session_code,starts_on").order("starts_on",{ascending:false}).limit(36);
    if(sessions.error){renderMessage("Monthly sessions could not be loaded: "+sessions.error.message);return;}
    panelContent.innerHTML="";const heading=document.createElement("h3");heading.textContent="General Class Results · "+className;panelContent.append(heading);
    const intro=document.createElement("p");intro.textContent="Only published results for students in your registered class are shown. Equal scores share a position (1, 1, 3). Private contact and payment details are not displayed.";panelContent.append(intro);
    const wrap=document.createElement("div");wrap.className="form-field";const label=document.createElement("label");label.textContent="Monthly session";
    const select=document.createElement("select");select.setAttribute("aria-label","Choose monthly results session");const all=document.createElement("option");all.value="";all.textContent="All published sessions";select.append(all);
    (sessions.data||[]).forEach(x=>{const o=document.createElement("option");o.value=x.id;o.textContent=x.title||x.session_code||"Monthly session";select.append(o);});wrap.append(label,select);panelContent.append(wrap);
    const list=document.createElement("div");list.className="admin-student-list";panelContent.append(list);
    addRseenListSearch(list,"Search results by student's full registered name or student ID…");
    async function load(){list.innerHTML="<p>Loading published results…</p>";const result=await supabaseClient.rpc("get_rseen_class_results",{p_session_id:select.value||null});if(result.error){list.textContent="Class results could not be loaded: "+result.error.message;return;}list.innerHTML="";const rows=result.data||[];if(!rows.length){const empty=document.createElement("section");empty.className="admin-record-card";empty.textContent="No published results are available for this class in the selected session.";list.append(empty);return;}const count=document.createElement("p");count.textContent=rows.length+" published result(s) for "+className+".";list.append(count);rows.forEach(row=>{const card=document.createElement("article");card.className="admin-record-card rseen-class-result-card";const name=document.createElement("h4");name.className="rseen-class-result-name";name.textContent="#"+row.class_position+" · "+(row.full_name||row.student_name||"RSEEN Student");card.append(name);const meta=document.createElement("p");meta.textContent=[row.student_code?"Student ID: "+row.student_code:null,row.class_level,row.session_title].filter(Boolean).join(" · ");card.append(meta);if(row.is_leader){const leaderBadge=document.createElement("p");leaderBadge.className="rseen-leader-status-badge";leaderBadge.textContent="★ RSEEN STUDENT LEADER · "+(row.leadership_position||"EXCOS");card.append(leaderBadge);}const score=document.createElement("p");score.textContent="Overall score: "+Number(row.overall_percent).toFixed(2)+"%";card.append(score);if(row.rating_band){const rating=document.createElement("p");rating.textContent="Achievement level: "+row.rating_band;card.append(rating);}if(row.student_id===identity.user.id){const own=document.createElement("p");own.textContent="This is your class position.";own.style.fontWeight="700";card.append(own);}list.append(card);});}
    select.addEventListener("change",load);await load();
  }

  async function renderStudentResultsPanel() {
    panelContent.innerHTML="<p>Loading your approved monthly results…</p>";
    const auth=await supabaseClient.auth.getSession();const user=auth.data.session?.user;if(!user){renderMessage("Please sign in to view your results.");return;}
    const result=await supabaseClient.from("student_results").select("student_id,session_id,assignment_percent,test_percent,examination_percent,course_percent,overall_percent,grading_scheme,rating_band,finalized,monthly_sessions(title)").eq("student_id",user.id).eq("finalized",true).order("finalized_at",{ascending:false}).limit(100);
    if(result.error){renderMessage("Your results could not be loaded: "+result.error.message);return;}
    panelContent.innerHTML="";
    const readOnlyNotice=document.createElement("p");readOnlyNotice.className="student-result-footnote";readOnlyNotice.textContent="Official results are read-only and cannot be edited by students. If you believe a result is incorrect, submit a request through Result Appeals & Academic Review.";panelContent.append(readOnlyNotice);
    if(!result.data?.length){const empty=document.createElement("p");empty.textContent="Your approved monthly results will appear here after the administrator publishes them.";panelContent.append(empty);return;}
    const [ownProfile,leadership]=await Promise.all([
      supabaseClient.from("profiles").select("full_name").eq("id",user.id).maybeSingle(),
      supabaseClient.from("leadership_profiles").select("position_title,appointed_on").eq("student_user_id",user.id).eq("profile_category","excos").eq("is_published",true).order("appointed_on",{ascending:false}).limit(1).maybeSingle()
    ]);
    if(ownProfile.error||leadership.error){renderMessage("Your identity details could not be confirmed: "+(ownProfile.error||leadership.error).message);return;}
    const registeredFullName=ownProfile.data?.full_name||user.user_metadata?.full_name||"";
    result.data.forEach(row=>{
      const card=document.createElement("section");card.className="student-result-card rseen-personal-result-card";
      const head=document.createElement("div");head.className="student-result-head";
      const identity=document.createElement("div");
      const kicker=document.createElement("span");kicker.className="overview-section-kicker";kicker.textContent="OFFICIAL MONTHLY RESULT";
      const heading=document.createElement("h3");heading.textContent=(registeredFullName?registeredFullName+" · ":"")+(row.monthly_sessions?.title||"Monthly result");
      identity.append(kicker,heading);
      if(leadership.data){
        const leaderTag=document.createElement("p");leaderTag.className="rseen-leader-status-badge";
        leaderTag.textContent="★ RSEEN STUDENT LEADER · "+(leadership.data.position_title||"EXCOS");
        identity.append(leaderTag);
      }
      const scoreBox=document.createElement("div");scoreBox.className="student-result-score";
      const score=document.createElement("strong");score.textContent=Number(row.overall_percent).toFixed(2)+"%";
      const scoreLabel=document.createElement("small");scoreLabel.textContent="Overall score";
      scoreBox.append(score,scoreLabel);head.append(identity,scoreBox);
      const award=document.createElement("div");award.className="student-result-award";
      const medal=document.createElement("span");medal.textContent="✦";
      const ratingCopy=document.createElement("span");
      const rating=document.createElement("strong");rating.textContent=row.rating_band||"Rating pending";
      const ratingHint=document.createElement("small");ratingHint.textContent="Achievement level";
      ratingCopy.append(rating,ratingHint);award.append(medal,ratingCopy);
      const categories=document.createElement("div");categories.className="student-result-categories";
      (row.grading_scheme==="tests-25-examinations-70-courses-5"?[["Tests",row.test_percent,25],["Examinations",row.examination_percent,70],["Courses",row.course_percent,5]]:[["Assignments",row.assignment_percent,15],["Tests",row.test_percent,20],["Examinations",row.examination_percent,60],["Courses",row.course_percent,5]]).forEach(([label,value,weight])=>{
        const line=document.createElement("div");line.className="student-result-category";
        const top=document.createElement("div");top.className="student-result-category-top";
        const name=document.createElement("strong");name.textContent=label+" · "+weight+"% weight · "+Number(value||0).toFixed(1)+" × "+weight+"% = "+(Number(value||0)*Number(weight)/100).toFixed(2)+" points";
        const percent=document.createElement("span");percent.textContent=Number(value||0).toFixed(1)+"%";
        top.append(name,percent);
        const track=document.createElement("div");track.className="student-result-track";
        const fill=document.createElement("span");fill.style.width=Math.max(0,Math.min(100,Number(value)||0))+"%";track.append(fill);
        line.append(top,track);categories.append(line);
      });
      const footer=document.createElement("p");footer.className="student-result-footnote";footer.textContent=row.grading_scheme==="tests-25-examinations-70-courses-5"?"Published monthly result · Final score = Tests 25% + Examinations 70% + Courses 5%.":"Published monthly result · Final score = Assignments 15% + Tests 20% + Examinations 60% + Courses 5%.";
      const actions=document.createElement("div");actions.className="admin-action-row";
      const detailBtn=document.createElement("button");detailBtn.type="button";detailBtn.className="btn btn-secondary";detailBtn.textContent="View marked activities";
      const downloadBtn=document.createElement("button");downloadBtn.type="button";downloadBtn.className="btn btn-primary";downloadBtn.textContent="Download detailed score sheet";
      const certificateBtn=document.createElement("button");certificateBtn.type="button";certificateBtn.className="btn btn-secondary";certificateBtn.textContent="View monthly certificates";certificateBtn.onclick=()=>selectPanel(PORTALS.student.panels.find(p=>p.id==="certificates"));
      const detailsBox=document.createElement("section");detailsBox.className="admin-record-card";detailsBox.hidden=true;
      detailBtn.onclick=async()=>{if(!detailsBox.hidden){detailsBox.hidden=true;return;}detailBtn.disabled=true;detailsBox.hidden=false;detailsBox.textContent="Loading marked activities…";try{const rows=await getMonthlyActivityMarkRows(user.id,row.session_id);detailsBox.innerHTML="";rows.forEach(x=>{const p=document.createElement("p");p.textContent=x.activity.title+" · "+x.activity.activity_type+" · "+(x.submission?String(x.submission.score??"Not marked")+" / "+String(x.activity.max_score??"—")+" · "+x.submission.status:"Not submitted");detailsBox.append(p);if(x.submission?.examiner_feedback){const fb=document.createElement("small");fb.textContent="Marker feedback: "+x.submission.examiner_feedback;detailsBox.append(fb);}});}catch(e){detailsBox.textContent="Unable to load marks: "+e.message;}finally{detailBtn.disabled=false;}};
      downloadBtn.onclick=async()=>{downloadBtn.disabled=true;try{const rows=await getMonthlyActivityMarkRows(user.id,row.session_id);exportMonthlyScoreCSV(row,user.email||user.id,rows);}catch(e){window.alert("Download failed: "+e.message);}finally{downloadBtn.disabled=false;}};
      actions.append(detailBtn,downloadBtn,certificateBtn);
      card.append(head,award,categories,footer,actions,detailsBox);panelContent.append(card);
    });
    addRseenListSearch(panelContent.querySelectorAll(".student-result-card").length ? panelContent : null,"Search your result by full registered name, month or score…");
  }

  async function getStudentIdentity() {
    const auth=await supabaseClient.auth.getSession();
    const user=auth.data.session?.user;
    if(!user) throw new Error("Please sign in to continue.");
    const [profile,student]=await Promise.all([
      supabaseClient.from("profiles").select("full_name,avatar_url,phone").eq("id",user.id).maybeSingle(),
      supabaseClient.from("student_profiles").select("student_code,class_level,department,school_name").eq("user_id",user.id).maybeSingle()
    ]);
    if(profile.error)throw profile.error;
    if(student.error)throw student.error;
    return {user,profile:profile.data||{},student:student.data||{}};
  }

  async function appendStudentResourceCards(mode,target=panelContent){
    const identity=await getStudentIdentity();const activeSession=await supabaseClient.from("monthly_sessions").select("id").eq("status","active").order("starts_on",{ascending:false}).limit(1).maybeSingle();if(activeSession.error)throw activeSession.error;const [rr,sr]=await Promise.all([supabaseClient.from("learning_resources").select("id,resource_type,exam_name,class_level,department,subject_id,title,description,content,resource_url,topic,estimated_minutes,learning_objectives,exam_year,exam_subject,source_name,source_verified,access_note,library_category,author_name,reading_level,is_featured,created_at,updated_at").eq("is_published",true).order("is_featured",{ascending:false}).order("updated_at",{ascending:false}).limit(500),activeSession.data?supabaseClient.from("subject_selections").select("subject_offerings(subject_id)").eq("student_id",identity.user.id).eq("session_id",activeSession.data.id):Promise.resolve({data:[],error:null})]);if(rr.error||sr.error)throw(rr.error||sr.error);
    const chosen=new Set((sr.data||[]).map(x=>x.subject_offerings?.subject_id).filter(Boolean));const level=identity.student.class_level,department=identity.student.department;
    const rows=(rr.data||[]).filter(x=>(!x.class_level||x.class_level===level)&&(!x.department||x.department==="General"||!department||x.department===department)&&(!x.subject_id||chosen.has(x.subject_id))&&(mode==="external"?!!x.exam_name&&((level==="JSS 3"&&x.exam_name==="BECE")||(level==="SSS 3"&&["WAEC","NECO","JAMB"].includes(x.exam_name))):mode==="learning"?!x.exam_name&&["course","lesson","video","study_guide"].includes(x.resource_type):!x.exam_name));
    const section=document.createElement("section");section.className="admin-record-card rseen-student-library";const h=document.createElement("h3");h.textContent=mode==="external"?"Your External Exam Preparation":mode==="learning"?"Your courses and lessons":"RSEEN Digital Library";const intro=document.createElement("p");const examEligible=level==="JSS 3"||level==="SSS 3";intro.textContent=mode==="external"?(level==="JSS 3"?"JSS3 BECE preparation only.":level==="SSS 3"?"SSS3 WAEC, NECO and JAMB preparation only.":"External examination preparation is reserved for JSS3 (BECE) and SSS3 (WAEC, NECO and JAMB)."):"Resources are filtered for your class, department and selected subjects.";section.append(h,intro);const tools=document.createElement("div");tools.className="rseen-library-tools";const search=document.createElement("input");search.type="search";search.placeholder="Search title or topic";const filter=document.createElement("select");[["all","All content"],["course","Courses"],["lesson","Lessons"],["video","Videos"],["study_guide","Books and study guides"]].forEach(([v,t])=>{const o=document.createElement("option");o.value=v;o.textContent=t;filter.append(o);});const categoryFilter=document.createElement("select");[["all","All library sections"],["textbook","Textbooks"],["story","Storybooks"],["funny","Funny stories"],["emotional","Emotional stories"],["motivational","Motivational reading"],["biography","Biographies & role models"],["fiction","Fiction & adventures"],["life_skills","Life skills"],["science","Science & discovery"],["general","General knowledge"],["exam_revision","Exam revision"]].forEach(([v,t])=>{const o=document.createElement("option");o.value=v;o.textContent=t;categoryFilter.append(o);});const examFilter=document.createElement("select");examFilter.innerHTML="<option value=\"all\">All examinations</option>";if(mode==="external"){[...new Set(rows.map(x=>x.exam_name).filter(Boolean))].forEach(name=>{const o=document.createElement("option");o.value=name;o.textContent=name;examFilter.append(o);});}if(mode==="general")tools.append(search,filter,categoryFilter);else tools.append(search,filter);if(mode==="external")tools.append(examFilter);const list=document.createElement("div");list.className="rseen-student-resource-list";section.append(h,intro,tools,list);
    function draw(){list.innerHTML="";const term=search.value.toLowerCase().trim();const visible=rows.filter(x=>(filter.value==="all"||x.resource_type===filter.value)&&(mode!=="general"||categoryFilter.value==="all"||(x.library_category||"textbook")===categoryFilter.value)&&(mode!=="external"||!examFilter||examFilter.value==="all"||x.exam_name===examFilter.value)&&(!term||[x.title,x.topic,x.description,x.resource_type,x.exam_name,x.exam_subject,x.exam_year,x.library_category,x.author_name].join(" ").toLowerCase().includes(term)));const count=document.createElement("p");count.textContent=visible.length+" resource(s)";list.append(count);if(!visible.length){const empty=document.createElement("p");empty.textContent=mode==="external"?(level==="JSS 3"?"No BECE materials have been published for JSS3 yet.":level==="SSS 3"?"No WAEC, NECO or JAMB materials have been published for SSS3 yet.":"This panel is only available to JSS3 and SSS3 students."):"No matching resources have been published yet.";list.append(empty);}visible.forEach(x=>{const c=document.createElement("article");c.className="rseen-student-resource-card rseen-library-item";if(x.is_featured)c.classList.add("is-featured");const t=document.createElement("h4");t.textContent=x.title;const meta=document.createElement("small");meta.textContent=[x.library_category||x.resource_type,x.author_name?"By "+x.author_name:"",x.reading_level,x.resource_type,x.exam_name,x.class_level,x.department,x.exam_subject,x.exam_year,x.topic,x.source_name,x.source_verified?"Source checked":"",x.estimated_minutes?x.estimated_minutes+" min":""].filter(Boolean).join(" · ");c.append(t,meta);if(x.description){const p=document.createElement("p");p.textContent=x.description;c.append(p);}if(x.access_note){const p=document.createElement("p");p.textContent="Access note: "+x.access_note;c.append(p);}if(x.learning_objectives){const p=document.createElement("p");p.textContent="Learning objectives: "+x.learning_objectives;c.append(p);}if(x.content){const d=document.createElement("details");const sum=document.createElement("summary");sum.textContent="Open lesson content";const body=document.createElement("div");body.className="rseen-resource-content";body.textContent=x.content;d.append(sum,body);c.append(d);}if(x.resource_url){try{const u=new URL(x.resource_url);if(["https:","http:"].includes(u.protocol)){const a=document.createElement("a");a.href=u.href;a.target="_blank";a.rel="noopener noreferrer";a.textContent=x.resource_type==="video"?"Watch lesson":"Open / Download";c.append(a);}}catch(_){}}list.append(c);});}search.oninput=draw;filter.onchange=draw;if(mode==="general")categoryFilter.onchange=draw;if(mode==="external")examFilter.onchange=draw;draw();target.append(section);return rows.length;
  }

  async function renderStudentDailyCourse(){
    const section=document.createElement("section");
    section.className="admin-record-card rseen-daily-course";
    const heading=document.createElement("h3");
    heading.textContent="Today's Personal Course";
    const intro=document.createElement("p");
    intro.textContent="One course lesson each day. Read the lesson, review its learning goals and record what you learned.";
    const status=document.createElement("p");
    status.setAttribute("role","status");
    status.setAttribute("aria-live","polite");
    status.textContent="Loading today's course…";
    section.append(heading,intro,status);
    panelContent.append(section);
    let result;
    try{
      result=await supabaseClient.rpc("get_rseen_daily_course");
    }catch(error){
      status.textContent="Today's course could not load: "+(error?.message||"Please check your connection and refresh.");
      return;
    }
    if(result.error){
      const message=String(result.error.message||"");
      status.textContent=message.includes("No published daily course")
        ?"No course has been published for your class yet. RSEEN Administration must publish a daily lesson."
        :"Today's course could not load: "+(message||"Please refresh and try again.");
      const retry=document.createElement("button");
      retry.type="button";retry.className="btn btn-secondary";retry.textContent="Try again";
      retry.addEventListener("click",async()=>{retry.disabled=true;retry.textContent="Refreshing…";section.remove();await renderStudentDailyCourse();});
      section.append(retry);
      return;
    }
    const course=result.data?.[0];
    if(!course){
      status.textContent="No daily course is available yet. Please check again later.";
      const retry=document.createElement("button");
      retry.type="button";retry.className="btn btn-secondary";retry.textContent="Refresh course";
      retry.addEventListener("click",async()=>{retry.disabled=true;retry.textContent="Refreshing…";section.remove();await renderStudentDailyCourse();});
      section.append(retry);
      return;
    }
    status.textContent=(course.course_date||"Today's lesson")+" · "+(course.estimated_minutes||20)+" minutes";
    const title=document.createElement("h4");
    title.textContent=course.title||"Today's lesson";
    const description=document.createElement("p");
    description.textContent=course.description||course.topic||"Read today's lesson carefully.";
    section.append(title,description);
    if(course.learning_objectives){
      const goals=document.createElement("p");
      goals.textContent="Learning goals: "+course.learning_objectives;
      section.append(goals);
    }
    if(course.content){
      const body=document.createElement("div");
      body.className="rseen-resource-content";
      body.textContent=course.content;
      section.append(body);
    }
    if(course.resource_url){
      try{
        const url=new URL(course.resource_url);
        if(["https:","http:"].includes(url.protocol)){
          const link=document.createElement("a");
          link.href=url.href;
          link.target="_blank";
          link.rel="noopener noreferrer";
          link.textContent="Open course material";
          section.append(link);
        }
      }catch(_){}
    }
    if(course.completed_at){
      const done=document.createElement("p");
      done.className="rseen-learning-complete-note";
      done.textContent="Completed today. Your progress has been saved.";
      section.append(done);
      return;
    }
    const reflection=document.createElement("textarea");
    reflection.rows=3;
    reflection.maxLength=1500;
    reflection.setAttribute("aria-label","Daily lesson reflection");
    reflection.placeholder="What is one important thing you learned today? (optional)";
    const complete=document.createElement("button");
    complete.type="button";
    complete.className="btn btn-primary";
    complete.textContent="Mark Today's Course Complete";
    const feedback=document.createElement("p");
    feedback.setAttribute("role","status");
    feedback.setAttribute("aria-live","polite");
    complete.addEventListener("click",async()=>{
      if(complete.disabled)return;
      complete.disabled=true;
      feedback.textContent="Saving your progress…";
      try{
        const saved=await supabaseClient.rpc("complete_rseen_daily_course",{
          p_assignment_id:course.assignment_id,
          p_reflection:reflection.value.trim()||null
        });
        if(saved.error)throw saved.error;
        if(saved.data!==true)throw new Error("The server did not confirm your course completion. Please try again.");
        reflection.disabled=true;
        complete.textContent="Completed";
        const done=document.createElement("p");
        done.className="rseen-learning-complete-note";
        done.textContent="Completed today. Your progress has been saved.";
        section.append(done);
        feedback.textContent="Well done! Your daily course completion is saved to your student account.";
      }catch(error){
        feedback.textContent="Could not save completion: "+(error?.message||"Please check your connection and try again.");
        complete.disabled=false;
      }
    });
    section.append(reflection,complete,feedback);
  }  async function renderStudentLearningCentrePanel() {
    panelContent.innerHTML="";
    // Each learning section loads independently so one temporary error cannot hide the others.
    try{
      await renderStudentAiContentPanel("learning-centre");
    }catch(error){
      const note=document.createElement("section");
      note.className="admin-record-card";
      note.textContent="Monthly course activities could not load: "+(error?.message||"Please refresh and try again.");
      panelContent.append(note);
    }
    try{
      await renderStudentDailyCourse();
    }catch(error){
      const note=document.createElement("section");
      note.className="admin-record-card";
      note.textContent="Daily course could not load: "+(error?.message||"Please refresh and try again.");
      panelContent.append(note);
    }
    try{
      await appendStudentResourceCards("learning");
    }catch(error){
      const note=document.createElement("section");
      note.className="admin-record-card";
      note.textContent="Learning resources could not be loaded: "+(error?.message||"Please refresh and try again.");
      panelContent.append(note);
    }
  }  async function renderStudentLearningResourcesPanel() {
    panelContent.innerHTML="<p>Loading your study library…</p>";
    try{panelContent.innerHTML="";await appendStudentResourceCards("general");}
    catch(error){renderMessage("Study materials could not be loaded: "+error.message);}
  }

  async function renderStudentExternalExamPanel() {
    panelContent.innerHTML="<p>Loading external examination preparation…</p>";
    try{panelContent.innerHTML="";await appendStudentResourceCards("external");}
    catch(error){renderMessage("External examination resources could not be loaded: "+error.message);}
  }

  async function renderStudentMonthlyProgressPanel() {
    panelContent.innerHTML="<p>Loading your monthly progress…</p>";
    try{
      const identity=await getStudentIdentity();
      const sessionRes=await supabaseClient.from("monthly_sessions").select("id,title,starts_on,ends_on,monthly_fee_ngn").eq("status","active").order("starts_on",{ascending:false}).limit(1).maybeSingle();
      if(sessionRes.error)throw sessionRes.error;
      panelContent.innerHTML="";
      const session=sessionRes.data;
      if(!session){const empty=document.createElement("p");empty.textContent="There is no active monthly session. Your tracker will appear when RSEEN opens the next session.";panelContent.append(empty);return;}
      const selectionRes=await supabaseClient.from("subject_selections").select("subject_offering_id").eq("student_id",identity.user.id).eq("session_id",session.id);
      if(selectionRes.error)throw selectionRes.error;
      const selected=(selectionRes.data||[]).filter(x=>x.subject_offering_id);
      const activitiesQuery=supabaseClient.from("academic_activities")
        .select("id,activity_type,title,due_at,duration_minutes,subject_offering_id")
        .eq("session_id",session.id).eq("is_published",true);
      if(selected.length)activitiesQuery.in("subject_offering_id",selected.map(x=>x.subject_offering_id));
      else activitiesQuery.limit(0);
      const activitiesRes=await activitiesQuery;
      if(activitiesRes.error)throw activitiesRes.error;
      const activities=activitiesRes.data||[];
      const ids=activities.map(x=>x.id);
      let submissions=[];
      if(ids.length){
        const subRes=await supabaseClient.from("activity_submissions").select("activity_id,status,submitted_at,score").eq("student_id",identity.user.id).in("activity_id",ids);
        if(subRes.error)throw subRes.error;
        submissions=subRes.data||[];
      }
      const completed=new Set(submissions.filter(x=>x.submitted_at||["submitted","graded","returned"].includes(String(x.status||"").toLowerCase())).map(x=>x.activity_id));
      const head=document.createElement("section");head.className="admin-record-card";
      const title=document.createElement("h3");title.textContent=session.title||"Current monthly session";
      const period=document.createElement("p");period.textContent="Monthly period: "+session.starts_on+" to "+session.ends_on+" · Monthly fee: ₦"+Number(session.monthly_fee_ngn||500).toLocaleString("en-NG");
      const deadline=document.createElement("p");const end=new Date(session.ends_on+"T23:59:59");deadline.textContent="Deadline: "+end.toLocaleString("en-NG",{dateStyle:"full",timeStyle:"short"});
      const selectedCount=document.createElement("p");selectedCount.textContent=selected.length+" of 8 subjects selected";
      head.append(title,period,deadline,selectedCount);panelContent.append(head);
      const categories=[["assignment","Assignments",8],["test","Tests",8],["examination","Examinations",8],["course","Course activities",8]];
      categories.forEach(([type,label,target])=>{
        const rows=activities.filter(x=>x.activity_type===type);
        const done=rows.filter(x=>completed.has(x.id)).length;
        const card=document.createElement("section");card.className="admin-record-card";
        const h=document.createElement("h4");h.textContent=label+" · "+done+" of "+rows.length+" completed";
        const bar=document.createElement("div");bar.style.height="9px";bar.style.background="#e7f1ea";bar.style.borderRadius="20px";bar.style.overflow="hidden";
        const fill=document.createElement("span");fill.style.display="block";fill.style.height="100%";fill.style.width=(rows.length?Math.min(100,done/rows.length*100):0)+"%";fill.style.background="#087b50";bar.append(fill);
        const note=document.createElement("p");note.textContent="Monthly target: "+target+" · Published: "+rows.length+" · Remaining: "+Math.max(0,rows.length-done);
        card.append(h,bar,note);panelContent.append(card);
      });
      panelContent.append(renderMonthlyMarkingGuide("student"));
    }catch(error){renderMessage("Your monthly progress could not be loaded: "+error.message);}
  }


  async function renderStudentRewardsPanel() {
    const identity=await getStudentIdentity();panelContent.innerHTML="<p>Loading RSEEN gifts and prizes…</p>";
    const [rewardRes,sessionRes]=await Promise.all([
      supabaseClient.from("rewards").select("id,student_id,session_id,reward_type,position,amount_ngn,description,payout_status,created_at,award_published,winner_name,winner_student_code,winner_class_level,score_percent,gift_receipt_status,gift_confirmed_at,gift_issue_reported_at").eq("reward_type","gift").order("created_at",{ascending:false}).limit(300),
      supabaseClient.from("monthly_sessions").select("id,title,session_code").order("starts_on",{ascending:false}).limit(36)
    ]);
    if(rewardRes.error||sessionRes.error){renderMessage("Gift and Prize information could not be loaded: "+(rewardRes.error||sessionRes.error).message);return;}
    panelContent.innerHTML="";const heading=document.createElement("h3");heading.className="rseen-gift-hall-title";heading.textContent="RSEEN Gift & Prize Hall";panelContent.append(heading);
    const intro=document.createElement("p");intro.textContent="Published gifts are visible to all students. Only the selected winner can confirm receipt or report a problem.";panelContent.append(intro);
    const sessions=new Map((sessionRes.data||[]).map(x=>[x.id,x]));
    const visible=(rewardRes.data||[]).filter(r=>(r.award_published===true&&["approved","paid"].includes(r.payout_status))||r.student_id===identity.user.id);
    if(!visible.length){const empty=document.createElement("section");empty.className="admin-record-card";empty.textContent="No gift awards have been published yet.";panelContent.append(empty);return;}
    visible.forEach(reward=>{
      const card=document.createElement("article");card.className="admin-record-card rseen-gift-award-card";
      const winner=document.createElement("h4");winner.className="rseen-gift-winner-name";winner.textContent=reward.winner_name||"RSEEN Student";card.append(winner);
      const meta=document.createElement("p");meta.textContent=[reward.winner_student_code?"Student ID: "+reward.winner_student_code:null,reward.winner_class_level?"Class: "+reward.winner_class_level:null,reward.position?"Position: #"+reward.position:null].filter(Boolean).join(" · ");card.append(meta);
      const score=document.createElement("p");score.textContent="Official score: "+(reward.score_percent==null?"Not recorded":Number(reward.score_percent).toFixed(2)+"%");card.append(score);
      const gift=document.createElement("p");gift.textContent="Gift / Prize: "+(reward.description||"RSEEN Gift Award");card.append(gift);
      const se=sessions.get(reward.session_id);const session=document.createElement("p");session.textContent="Monthly session: "+(se?.title||se?.session_code||"RSEEN monthly session");card.append(session);
      const amount=document.createElement("p");amount.textContent=reward.amount_ngn!=null?"Gift amount / value: ₦"+Number(reward.amount_ngn).toLocaleString("en-NG"):"Gift amount / value: As described";card.append(amount);
      const payout=document.createElement("p");payout.textContent="Award status: "+String(reward.payout_status||"pending").toUpperCase();card.append(payout);
      const rs=reward.gift_receipt_status||"awaiting_confirmation";const receipt=document.createElement("p");
      receipt.textContent="Gift delivery: "+(rs==="confirmed"?"GIFT RECEIVED AND CONFIRMED":rs==="issue_reported"?"WINNER REPORTED A PROBLEM":"AWAITING WINNER CONFIRMATION")+(reward.gift_confirmed_at?" · "+new Date(reward.gift_confirmed_at).toLocaleString("en-NG"):"");card.append(receipt);

      if(reward.student_id===identity.user.id){
        const own=document.createElement("p");own.textContent="This award is assigned to your account.";card.append(own);
        if(rs==="awaiting_confirmation"){
          const actions=document.createElement("div");actions.className="admin-action-row";
          const confirm=document.createElement("button");confirm.type="button";confirm.className="btn btn-primary";confirm.textContent="Confirm Gift Received";
          const report=document.createElement("button");report.type="button";report.className="btn btn-secondary";report.textContent="Report a Problem";
          const status=document.createElement("p");status.setAttribute("role","status");
          confirm.onclick=async()=>{if(!window.confirm("Confirm that you have actually received this gift? All students will be able to see your confirmation."))return;confirm.disabled=true;report.disabled=true;status.textContent="Saving confirmation…";const out=await supabaseClient.rpc("respond_to_rseen_gift",{p_reward_id:reward.id,p_action:"confirm_received",p_note:null});if(out.error){status.textContent="Could not confirm: "+out.error.message;confirm.disabled=false;report.disabled=false;return;}await renderStudentRewardsPanel();};
          report.onclick=async()=>{const note=window.prompt("Describe the issue (for example, gift not received or incorrect amount).");if(note===null)return;if(!note.trim()){status.textContent="Please enter an explanation.";return;}confirm.disabled=true;report.disabled=true;status.textContent="Sending report…";const out=await supabaseClient.rpc("respond_to_rseen_gift",{p_reward_id:reward.id,p_action:"report_issue",p_note:note.trim()});if(out.error){status.textContent="Could not send report: "+out.error.message;confirm.disabled=false;report.disabled=false;return;}await renderStudentRewardsPanel();};
          actions.append(confirm,report);card.append(actions,status);
        }
      }
      panelContent.append(card);
    });
    addRseenListSearch(panelContent,"Search gifts by winner full name, class or student ID…");
  }

  async function renderStudentScholarshipsPanel() {
    const identity=await getStudentIdentity();
    panelContent.innerHTML="<p>Loading scholarships…</p>";
    const [scholarships,applications]=await Promise.all([
      supabaseClient.from("scholarships").select("id,title,description,eligibility,award_description,application_opens,application_closes").eq("is_active",true).order("created_at",{ascending:false}),
      supabaseClient.from("scholarship_applications").select("id,scholarship_id,statement,status,created_at").eq("student_id",identity.user.id).order("created_at",{ascending:false})
    ]);
    if(scholarships.error||applications.error){renderMessage("Scholarship centre could not load: "+(scholarships.error||applications.error).message);return;}
    panelContent.innerHTML="";
    const heading=document.createElement("h3");heading.textContent="RSEEN Scholarship Centre";panelContent.append(heading);
    const map=new Map((scholarships.data||[]).map(x=>[x.id,x]));
    (scholarships.data||[]).forEach(item=>{const card=document.createElement("section");card.className="admin-record-card";const h=document.createElement("h4");h.textContent=item.title;const d=document.createElement("p");d.textContent=item.description||"Scholarship opportunity";const award=document.createElement("p");award.textContent=item.award_description||"Award details will be shared by RSEEN.";const dates=document.createElement("p");dates.textContent="Application period: "+(item.application_opens||"Open now")+" to "+(item.application_closes||"To be announced");card.append(h,d,award,dates);panelContent.append(card);});
    const form=document.createElement("form");form.className="auth-form admin-record-card";const formTitle=document.createElement("h3");formTitle.textContent="Submit a scholarship application";form.append(formTitle);
    const select=document.createElement("select");select.required=true;const first=document.createElement("option");first.value="";first.textContent="Choose an active scholarship";select.append(first);
    (scholarships.data||[]).forEach(item=>{const o=document.createElement("option");o.value=item.id;o.textContent=item.title;select.append(o);});
    const statement=document.createElement("textarea");statement.required=true;statement.rows=5;statement.maxLength=4000;statement.placeholder="Explain why you are applying and how this scholarship will support your education.";
    const label1=document.createElement("label");label1.textContent="Scholarship";const label2=document.createElement("label");label2.textContent="Your statement";form.append(label1,select,label2,statement);
    const submit=document.createElement("button");submit.type="submit";submit.className="btn btn-primary";submit.textContent="Submit application";const status=document.createElement("p");status.setAttribute("role","status");form.append(submit,status);panelContent.append(form);
    form.onsubmit=async event=>{event.preventDefault();const scholarship=map.get(select.value);if(!scholarship)return;const today=new Date().toISOString().slice(0,10);if(scholarship.application_opens&&today<scholarship.application_opens||scholarship.application_closes&&today>scholarship.application_closes){status.textContent="Applications for this scholarship are not currently open.";return;}if((applications.data||[]).some(x=>x.scholarship_id===select.value)){status.textContent="You have already submitted an application for this scholarship.";return;}submit.disabled=true;status.textContent="Submitting application…";const saved=await supabaseClient.from("scholarship_applications").insert({scholarship_id:select.value,student_id:identity.user.id,statement:statement.value.trim()});if(saved.error){status.textContent="Application could not be submitted: "+saved.error.message;submit.disabled=false;return;}status.textContent="Your scholarship application has been submitted for administrator review.";form.reset();await renderStudentScholarshipsPanel();};
    const history=document.createElement("section");history.className="admin-record-card";const histTitle=document.createElement("h3");histTitle.textContent="Your applications";history.append(histTitle);
    if(!applications.data?.length){const p=document.createElement("p");p.textContent="You have not submitted any scholarship applications yet.";history.append(p);}
    else applications.data.forEach(app=>{const row=document.createElement("p");row.textContent=(map.get(app.scholarship_id)?.title||"Scholarship")+" · "+String(app.status||"pending").toUpperCase()+" · "+new Date(app.created_at).toLocaleDateString("en-NG");history.append(row);});
    panelContent.append(history);
  }

  async function renderStudentAchievementsPanel() {
    const identity=await getStudentIdentity();
    panelContent.innerHTML="<p>Loading your achievements…</p>";
    const [results,rewards]=await Promise.all([
      supabaseClient.from("student_results").select("overall_percent,rating_band,position,level_position,finalized_at,monthly_sessions(title)").eq("student_id",identity.user.id).eq("finalized",true).order("finalized_at",{ascending:false}).limit(20),
      supabaseClient.from("rewards").select("reward_type,position,description,created_at").eq("student_id",identity.user.id).order("created_at",{ascending:false}).limit(30)
    ]);
    if(results.error||rewards.error){renderMessage("Achievements could not be loaded: "+(results.error||rewards.error).message);return;}
    panelContent.innerHTML="";const heading=document.createElement("h3");heading.textContent="My RSEEN Achievements";const intro=document.createElement("p");intro.textContent="Your achievements are based on finalized results and awards published to your account.";panelContent.append(heading,intro);
    const items=[];
    (results.data||[]).forEach(row=>items.push({title:row.rating_band||"Monthly result finalized",detail:(row.monthly_sessions?.title||"Monthly session")+" · "+Number(row.overall_percent||0).toFixed(2)+"% overall"}));
    (rewards.data||[]).forEach(row=>items.push({title:String(row.reward_type||"RSEEN award").replaceAll("_"," "),detail:row.description||"Award recorded by RSEEN"}));
    if(!items.length){const empty=document.createElement("p");empty.textContent="Your badges and achievements will appear here as RSEEN publishes results and awards.";panelContent.append(empty);return;}
    items.forEach(item=>{const card=document.createElement("section");card.className="admin-record-card";const h=document.createElement("h4");h.textContent="✦ "+item.title;const p=document.createElement("p");p.textContent=item.detail;card.append(h,p);panelContent.append(card);});
  }

  async function renderStudentSupportPanel(){
 const auth=await supabaseClient.auth.getSession(),user=auth.data.session?.user;if(!user)return renderAuthPanel("student");panelContent.innerHTML="";
 const h=document.createElement("h3");h.textContent="RSEEN Complaints & Support";const intro=document.createElement("p");intro.textContent="Report account, payment, learning, assessment or technical problems. Attach up to three screenshots or PDF files. Never send your password or banking PIN.";
 const contact=document.createElement("div");contact.className="rseen-contact-grid";const emailCard=document.createElement("section");emailCard.className="admin-record-card rseen-contact-card";const emailTitle=document.createElement("h4");emailTitle.textContent="Email RSEEN Administration";const email=document.createElement("a");email.href="mailto:Ayabidemi07@gmail.com";email.textContent="Ayabidemi07@gmail.com";email.className="rseen-contact-link";emailCard.append(emailTitle,email);const waCard=document.createElement("section");waCard.className="admin-record-card rseen-contact-card";const waTitle=document.createElement("h4");waTitle.textContent="RSEEN General WhatsApp Group";const wa=document.createElement("a");wa.href="https://chat.whatsapp.com/EWbAbzPNX9eKRUwsYlf4OW?s=cl&p=a&iam=2";wa.target="_blank";wa.rel="noopener noreferrer";wa.className="rseen-contact-link";wa.textContent="Join the General WhatsApp Group";waCard.append(waTitle,wa);contact.append(emailCard,waCard);
 const form=document.createElement("form");form.className="auth-form admin-record-card";const category=document.createElement("select");category.required=true;[["academic","Academic / learning"],["account","Account / login"],["payment","Payment / subscription"],["technical","Website / technical issue"],["assessment","Test / examination"],["complaint","Formal complaint"],["suggestion","Suggestion"],["other","Other"]].forEach(([v,t])=>{const o=document.createElement("option");o.value=v;o.textContent=t;category.append(o);});
 const priority=document.createElement("select");[["normal","Normal priority"],["high","High priority"],["urgent","Urgent"],["low","Low priority"]].forEach(([v,t])=>{const o=document.createElement("option");o.value=v;o.textContent=t;priority.append(o);});
 const subject=document.createElement("input");subject.required=true;subject.maxLength=120;subject.placeholder="Complaint title / what do you need help with?";const message=document.createElement("textarea");message.required=true;message.maxLength=5000;message.rows=6;message.placeholder="Describe what happened, what you expected, and what you already tried…";
 const files=document.createElement("input");files.type="file";files.multiple=true;files.accept="image/jpeg,image/png,image/webp,application/pdf";const hint=document.createElement("small");hint.textContent="Optional: up to 3 files, 5 MB each (JPG, PNG, WEBP or PDF).";const submit=document.createElement("button");submit.type="submit";submit.className="btn btn-primary";submit.textContent="Submit complaint / support ticket";const status=document.createElement("p");status.setAttribute("role","status");status.setAttribute("aria-live","polite");
 const wrap=(label,control)=>{const w=document.createElement("div");w.className="form-field";const l=document.createElement("label");l.textContent=label;w.append(l,control);return w;};form.append(wrap("Issue category",category),wrap("Priority",priority),wrap("Subject",subject),wrap("Describe your issue",message),wrap("Evidence / attachment",files),hint,submit,status);panelContent.append(h,intro,contact,form);
 form.onsubmit=async e=>{e.preventDefault();const selected=Array.from(files.files||[]);if(selected.length>3){status.textContent="Please attach no more than 3 files.";return;}if(selected.some(f=>f.size>5*1024*1024||!["image/jpeg","image/png","image/webp","application/pdf"].includes(f.type))){status.textContent="Each file must be 5 MB or less and be JPG, PNG, WEBP or PDF.";return;}submit.disabled=true;status.textContent="Submitting your ticket…";try{
 const saved=await supabaseClient.from("support_tickets").insert({student_id:user.id,subject:subject.value.trim(),message:message.value.trim(),category:category.value,priority:priority.value}).select("id,ticket_number").single();if(saved.error)throw saved.error;let uploaded=0,errors=[];
 for(const file of selected){const safe=file.name.replace(/[^a-zA-Z0-9._-]/g,"_").slice(-90),path=user.id+"/"+saved.data.id+"/"+(crypto.randomUUID?crypto.randomUUID():Date.now()+"-"+Math.random().toString(16).slice(2))+"-"+safe;const up=await supabaseClient.storage.from("rseen-support-attachments").upload(path,file,{contentType:file.type,upsert:false});if(up.error){errors.push(file.name+": "+up.error.message);continue;}const meta=await supabaseClient.from("support_ticket_attachments").insert({ticket_id:saved.data.id,student_id:user.id,storage_path:path,file_name:file.name,mime_type:file.type,file_size:file.size});if(meta.error){await supabaseClient.storage.from("rseen-support-attachments").remove([path]);errors.push(file.name+": "+meta.error.message);}else uploaded++;}
 status.textContent="Ticket "+saved.data.ticket_number+" submitted. RSEEN Administration can now review it."+(uploaded?" "+uploaded+" attachment(s) uploaded.":"")+(errors.length?" Attachment issue(s): "+errors.join("; "):"");form.reset();await loadTickets();
 }catch(err){status.textContent="Could not submit your ticket: "+err.message;}finally{submit.disabled=false;}};
 async function loadTickets(){const r=await supabaseClient.from("support_tickets").select("id,ticket_number,subject,message,category,priority,status,admin_response,admin_response_at,created_at").eq("student_id",user.id).order("created_at",{ascending:false}).limit(30);panelContent.querySelectorAll("[data-support-history]").forEach(x=>x.remove());const section=document.createElement("section");section.className="admin-record-card";section.dataset.supportHistory="true";const title=document.createElement("h4");title.textContent="My support tickets & replies";section.append(title);if(r.error){const p=document.createElement("p");p.textContent="Ticket history could not be loaded: "+r.error.message;section.append(p);}else if(!r.data?.length){const p=document.createElement("p");p.textContent="You have not submitted a ticket yet.";section.append(p);}else{const ids=r.data.map(x=>x.id),att=await supabaseClient.from("support_ticket_attachments").select("ticket_id,file_name,storage_path").in("ticket_id",ids);r.data.forEach(t=>{const card=document.createElement("article");card.className="rseen-ticket-card";const name=document.createElement("strong");name.textContent=t.ticket_number+" · "+t.subject;const meta=document.createElement("p");meta.textContent=[t.category,String(t.priority).toUpperCase(),String(t.status).replaceAll("_"," ").toUpperCase(),new Date(t.created_at).toLocaleString("en-NG")].join(" · ");const body=document.createElement("p");body.textContent=t.message;card.append(name,meta,body);(att.data||[]).filter(a=>a.ticket_id===t.id).forEach(a=>{const link=document.createElement("a");link.href="#";link.textContent="Attachment: "+a.file_name;link.onclick=async ev=>{ev.preventDefault();const signed=await supabaseClient.storage.from("rseen-support-attachments").createSignedUrl(a.storage_path,600);if(signed.error){meta.textContent=signed.error.message;return;}window.open(signed.data.signedUrl,"_blank","noopener");};card.append(link);});if(t.admin_response){const reply=document.createElement("div");reply.className="panel-guidance-tip";const label=document.createElement("strong");label.textContent="RSEEN ADMINISTRATION REPLY";const text=document.createElement("p");text.textContent=t.admin_response;reply.append(label,text);if(t.admin_response_at){const date=document.createElement("small");date.textContent="Replied "+new Date(t.admin_response_at).toLocaleString("en-NG");reply.append(date);}card.append(reply);}section.append(card);});}panelContent.append(section);}
 await loadTickets();
}

async function renderAdminComplaintsPanel(){
 panelContent.innerHTML="<p>Loading student complaints and support tickets…</p>";const r=await supabaseClient.from("support_tickets").select("id,ticket_number,student_id,subject,message,category,priority,status,admin_response,admin_response_at,created_at,updated_at").order("created_at",{ascending:false}).limit(200);if(r.error){renderMessage("Support inbox could not be loaded: "+r.error.message);return;}const tickets=r.data||[],ids=[...new Set(tickets.map(x=>x.student_id))];const [studentList,att]=await Promise.all([supabaseClient.rpc("admin_list_rseen_students"),tickets.length?supabaseClient.from("support_ticket_attachments").select("ticket_id,file_name,storage_path,mime_type,file_size").in("ticket_id",tickets.map(x=>x.id)):Promise.resolve({data:[],error:null})]);if(studentList.error||att.error){renderMessage("Ticket details could not be loaded: "+(studentList.error||att.error).message);return;}
 const profileMap=new Map((studentList.data||[]).map(x=>[x.user_id,{full_name:x.full_name,phone:x.phone}]));panelContent.innerHTML="";const intro=document.createElement("p");intro.textContent="Central support inbox. Review student issues, inspect evidence, set priority and status, and send a documented response. Students receive an in-app notification.";panelContent.append(intro);
 const tools=document.createElement("div");tools.className="rseen-support-filters";const search=document.createElement("input");search.type="search";search.placeholder="Search ticket, student or issue";const sf=document.createElement("select");[["all","All statuses"],["open","Open"],["in_progress","In progress"],["resolved","Resolved"],["closed","Closed"]].forEach(([v,t])=>{const o=document.createElement("option");o.value=v;o.textContent=t;sf.append(o);});const pf=document.createElement("select");[["all","All priorities"],["urgent","Urgent"],["high","High"],["normal","Normal"],["low","Low"]].forEach(([v,t])=>{const o=document.createElement("option");o.value=v;o.textContent=t;pf.append(o);});tools.append(search,sf,pf);panelContent.append(tools);const summary=document.createElement("p");summary.textContent=tickets.length+" ticket(s) · "+tickets.filter(x=>["open","in_progress"].includes(x.status)).length+" awaiting resolution";panelContent.append(summary);const list=document.createElement("div");list.className="rseen-admin-ticket-list";panelContent.append(list);
 function draw(){list.innerHTML="";const term=search.value.trim().toLowerCase();const rows=tickets.filter(t=>(sf.value==="all"||t.status===sf.value)&&(pf.value==="all"||t.priority===pf.value)&&(!term||[t.ticket_number,t.subject,t.message,t.student_id,profileMap.get(t.student_id)?.full_name].join(" ").toLowerCase().includes(term)));if(!rows.length){const p=document.createElement("p");p.textContent="No tickets match these filters.";list.append(p);}rows.forEach(t=>{const profile=profileMap.get(t.student_id)||{},card=document.createElement("article");card.className="rseen-admin-ticket";const h=document.createElement("h3");h.textContent=t.ticket_number+" · "+t.subject;const meta=document.createElement("p");meta.textContent=[profile.full_name||"Student",profile.phone||"",t.category,String(t.priority).toUpperCase(),new Date(t.created_at).toLocaleString("en-NG")].filter(Boolean).join(" · ");const body=document.createElement("p");body.textContent=t.message;const files=document.createElement("div");files.className="rseen-ticket-files";(att.data||[]).filter(x=>x.ticket_id===t.id).forEach(x=>{const b=document.createElement("button");b.type="button";b.className="btn btn-secondary";b.textContent="Open "+x.file_name;b.onclick=async()=>{const u=await supabaseClient.storage.from("rseen-support-attachments").createSignedUrl(x.storage_path,600);if(u.error){meta.textContent=u.error.message;return;}window.open(u.data.signedUrl,"_blank","noopener");};files.append(b);});
 const editor=document.createElement("div");editor.className="rseen-ticket-editor";const state=document.createElement("select");[["open","Open"],["in_progress","In progress"],["resolved","Resolved"],["closed","Closed"]].forEach(([v,t])=>{const o=document.createElement("option");o.value=v;o.textContent=t;state.append(o);});state.value=t.status;const priority=document.createElement("select");[["low","Low"],["normal","Normal"],["high","High"],["urgent","Urgent"]].forEach(([v,t])=>{const o=document.createElement("option");o.value=v;o.textContent=t;priority.append(o);});priority.value=t.priority;const reply=document.createElement("textarea");reply.rows=4;reply.maxLength=5000;reply.placeholder="Write an official response…";reply.value=t.admin_response||"";const save=document.createElement("button");save.type="button";save.className="btn btn-primary";save.textContent="Save response & update ticket";const feedback=document.createElement("p");feedback.setAttribute("role","status");save.onclick=async()=>{save.disabled=true;feedback.textContent="Saving…";const changed=reply.value.trim()!==String(t.admin_response||"").trim(),payload={status:state.value,priority:priority.value,admin_response:reply.value.trim()||null,updated_at:new Date().toISOString()};if(changed&&payload.admin_response){payload.admin_responded_by=(await supabaseClient.auth.getSession()).data.session?.user?.id;payload.admin_response_at=new Date().toISOString();}const updated=await supabaseClient.from("support_tickets").update(payload).eq("id",t.id).select("id").single();if(updated.error){feedback.textContent="Could not save: "+updated.error.message;save.disabled=false;return;}if(changed&&payload.admin_response){const n=await supabaseClient.from("notifications").insert({recipient_id:t.student_id,title:"RSEEN Support replied · "+t.ticket_number,message:"RSEEN Administration replied to your ticket: "+t.subject+". Open Complaints & Support to read the response.",category:"general"});feedback.textContent=n.error?"Ticket saved, but notification failed: "+n.error.message:"Response saved and student notified.";}else feedback.textContent="Ticket status and priority updated.";t.status=state.value;t.priority=priority.value;t.admin_response=payload.admin_response;t.admin_response_at=payload.admin_response_at||t.admin_response_at;save.disabled=false;draw();};if(t.admin_response){const prev=document.createElement("p");prev.className="rseen-previous-reply";prev.textContent="Previous response: "+t.admin_response;card.append(prev);}editor.append(document.createTextNode("Status"),state,document.createTextNode("Priority"),priority,document.createTextNode("Administrator response"),reply,save,feedback);card.append(h,meta,body,files,editor);list.append(card);});}
 [search,sf,pf].forEach(x=>x.addEventListener("input",draw));draw();
}

async function renderRseenFAQPanel(){
 const isAdmin=currentPortal===PORTALS.admin;panelContent.innerHTML="<p>Loading FAQs…</p>";
 const query=supabaseClient.from("rseen_faqs").select("id,category,question,answer,audience,sort_order,is_published,updated_at").order("sort_order",{ascending:true}).order("category",{ascending:true});
 const result=isAdmin?await query:await query.eq("is_published",true).in("audience",["all","student"]);
 if(result.error){renderMessage("Frequently Asked Questions could not be loaded: "+result.error.message);return;}
 const rows=result.data||[];panelContent.innerHTML="";
 const intro=document.createElement("p");intro.textContent=isAdmin?"Manage the official RSEEN help centre. Add, edit and publish answers for students or administrators. Unpublished FAQs remain hidden from students.":"Find quick answers about your RSEEN account, monthly learning, payments, assessments and support.";panelContent.append(intro);

 if(isAdmin){
  const card=document.createElement("section");card.className="admin-record-card rseen-faq-manager";const h=document.createElement("h3");h.textContent="FAQ Content Manager";card.append(h);
  const form=document.createElement("form");form.className="auth-form";const fields={};
  function field(key,label,type,required,options){const wrap=document.createElement("div");wrap.className="form-field";const l=document.createElement("label");l.textContent=label;let el;if(type==="select"){el=document.createElement("select");options.forEach(([v,t])=>{const o=document.createElement("option");o.value=v;o.textContent=t;el.append(o);});}else if(type==="textarea"){el=document.createElement("textarea");el.rows=key==="answer"?5:2;}else{el=document.createElement("input");el.type=type;}el.required=!!required;el.name=key;wrap.append(l,el);form.append(wrap);fields[key]=el;return el;}
  field("category","Category","text",true);field("question","Question","text",true);field("answer","Answer","textarea",true);field("audience","Who can see this?","select",true,[["all","Everyone"],["student","Students"],["admin","Administrators"]]);field("sort_order","Display order","number",false);field("is_published","Publication","select",true,[["true","Published"],["false","Draft / hidden"]]);
  const save=document.createElement("button");save.type="submit";save.className="btn btn-primary";save.textContent="Add FAQ";const clear=document.createElement("button");clear.type="button";clear.className="btn btn-secondary";clear.textContent="Clear";const status=document.createElement("p");status.setAttribute("role","status");form.append(save,clear,status);card.append(form);panelContent.append(card);let editing=null;
  function reset(){form.reset();fields.audience.value="all";fields.sort_order.value="100";fields.is_published.value="true";editing=null;save.textContent="Add FAQ";}clear.onclick=reset;
  form.onsubmit=async ev=>{ev.preventDefault();save.disabled=true;status.textContent="Saving FAQ…";try{const payload={category:fields.category.value.trim(),question:fields.question.value.trim(),answer:fields.answer.value.trim(),audience:fields.audience.value,sort_order:Number(fields.sort_order.value||100),is_published:fields.is_published.value==="true",updated_at:new Date().toISOString()};let saved;if(editing)saved=await supabaseClient.from("rseen_faqs").update(payload).eq("id",editing);else{payload.created_by=(await supabaseClient.auth.getSession()).data.session?.user?.id;saved=await supabaseClient.from("rseen_faqs").insert(payload);}if(saved.error)throw saved.error;status.textContent=editing?"FAQ updated.":"FAQ added.";reset();await refresh();}catch(err){status.textContent="Could not save FAQ: "+err.message;}finally{save.disabled=false;}};
  const list=document.createElement("div");list.className="rseen-faq-admin-list";card.append(list);
  async function refresh(){const r=await supabaseClient.from("rseen_faqs").select("id,category,question,answer,audience,sort_order,is_published").order("sort_order",{ascending:true});if(r.error){list.textContent=r.error.message;return;}list.innerHTML="";r.data.forEach(item=>{const row=document.createElement("article");row.className="rseen-course-row";const title=document.createElement("strong");title.textContent=item.category+" · "+item.question;const answer=document.createElement("p");answer.textContent=item.answer;const meta=document.createElement("small");meta.textContent=item.audience+" · "+(item.is_published?"Published":"Draft")+" · Order "+item.sort_order;const actions=document.createElement("div");actions.className="admin-action-row";const edit=document.createElement("button");edit.type="button";edit.className="btn btn-secondary";edit.textContent="Edit";edit.onclick=()=>{editing=item.id;Object.entries(fields).forEach(([k,el])=>{el.value=item[k]===null?"":String(item[k]);});save.textContent="Save changes";form.scrollIntoView({behavior:"smooth",block:"start"});};const toggle=document.createElement("button");toggle.type="button";toggle.className="btn btn-secondary";toggle.textContent=item.is_published?"Unpublish":"Publish";toggle.onclick=async()=>{toggle.disabled=true;const u=await supabaseClient.from("rseen_faqs").update({is_published:!item.is_published,updated_at:new Date().toISOString()}).eq("id",item.id);if(u.error)status.textContent=u.error.message;else{status.textContent="FAQ publication updated.";await refresh();}toggle.disabled=false;};actions.append(edit,toggle);row.append(title,answer,meta,actions);list.append(row);});}
  await refresh();
 }else{
  if(!rows.length){const p=document.createElement("p");p.textContent="There are no published FAQs for this dashboard yet.";panelContent.append(p);}
  const search=document.createElement("input");search.type="search";search.placeholder="Search frequently asked questions";search.setAttribute("aria-label","Search FAQs");const category=document.createElement("select");const cats=[...new Set(rows.map(x=>x.category))];const all=document.createElement("option");all.value="all";all.textContent="All categories";category.append(all);cats.forEach(x=>{const o=document.createElement("option");o.value=x;o.textContent=x;category.append(o);});const list=document.createElement("div");list.className="rseen-faq-list";panelContent.append(search,category,list);
  function draw(){list.innerHTML="";const term=search.value.trim().toLowerCase();const visible=rows.filter(x=>(category.value==="all"||x.category===category.value)&&(!term||[x.category,x.question,x.answer].join(" ").toLowerCase().includes(term)));if(!visible.length){const p=document.createElement("p");p.textContent="No FAQ matches your search.";list.append(p);}visible.forEach(x=>{const d=document.createElement("details");d.className="rseen-faq-item";const summary=document.createElement("summary");summary.textContent=x.category+" · "+x.question;const answer=document.createElement("p");answer.textContent=x.answer;d.append(summary,answer);list.append(d);});}
  search.oninput=draw;category.onchange=draw;draw();
  const contact=document.createElement("section");contact.className="admin-record-card rseen-support-contact";const h=document.createElement("h4");h.textContent="Still need help? Contact RSEEN Administration";const email=document.createElement("a");email.href="mailto:Ayabidemi07@gmail.com";email.textContent="Ayabidemi07@gmail.com";const wa=document.createElement("a");wa.href="https://wa.me/2349157204402";wa.target="_blank";wa.rel="noopener noreferrer";wa.className="btn btn-primary";wa.textContent="WhatsApp RSEEN Administration";contact.append(h,email,wa);panelContent.append(contact);
 }
}


  async function renderCommunityPublisher(mode, typeFilter = null) {
    const isAdmin=mode==="admin";
    const auth=await supabaseClient.auth.getSession(), user=auth.data?.session?.user;
    if(!user)return renderAuthPanel(mode);
    panelContent.innerHTML="";
    const heading=document.createElement("h3");
    heading.textContent=isAdmin?(typeFilter==="announcement"?"Announcement Publisher":"Celebrations & Promotions Manager"):(typeFilter==="announcement"?"RSEEN Announcements":"Celebrations & Promotions");
    panelContent.append(heading);
    const intro=document.createElement("p");
    intro.textContent=isAdmin?"Create posts with text, photos, videos, audio or recorded voice notes. Publish now, save drafts or schedule for later.":"Read official RSEEN announcements, celebrations and promotions, including photos, videos and voice notes.";
    panelContent.append(intro);
    const attachMedia=(card,item)=>{
      if(!item.media_url)return;
      const t=item.media_type||"";let el;
      if(t.startsWith("image/")){el=document.createElement("img");el.src=item.media_url;el.alt=item.media_name||item.title;el.loading="lazy";el.style.cssText="width:100%;max-height:420px;object-fit:contain;border-radius:12px;margin-top:10px";}
      else if(t.startsWith("video/")){el=document.createElement("video");el.src=item.media_url;el.controls=true;el.playsInline=true;el.style.cssText="width:100%;max-height:420px;border-radius:12px;margin-top:10px";}
      else if(t.startsWith("audio/")){el=document.createElement("audio");el.src=item.media_url;el.controls=true;el.style.cssText="width:100%;margin-top:10px";}
      else {el=document.createElement("a");el.href=item.media_url;el.target="_blank";el.rel="noopener noreferrer";el.textContent="Open attachment";}
      card.append(el);
    };
    if(isAdmin){
      const box=document.createElement("section");box.className="admin-record-card";
      const form=document.createElement("form");form.className="auth-form";
      const makeField=(label,control)=>{const w=document.createElement("div");w.className="form-field";const l=document.createElement("label");l.textContent=label;w.append(l,control);return w;};
      const title=document.createElement("input");title.required=true;title.maxLength=180;title.placeholder="Post title";
      const kind=document.createElement("select");[["announcement","Announcement"],["celebration","Celebration"],["promotion","Promotion"]].forEach(([v,l])=>{const o=document.createElement("option");o.value=v;o.textContent=l;kind.append(o);});kind.value=typeFilter||"announcement";if(typeFilter==="announcement")kind.disabled=true;
      const audience=document.createElement("select");[["all","All dashboards"],["students","Students only"],["admins","Admins only"]].forEach(([v,l])=>{const o=document.createElement("option");o.value=v;o.textContent=l;audience.append(o);});
      const body=document.createElement("textarea");body.rows=6;body.maxLength=12000;body.placeholder="Write the message or description. Emojis and paragraphs are supported.";
      const file=document.createElement("input");file.type="file";file.accept="image/*,video/mp4,video/webm,audio/*";
      const schedule=document.createElement("input");schedule.type="datetime-local";
      const hint=document.createElement("small");hint.textContent="Optional media: image, MP4/WebM video, audio file or voice note (max 100 MB).";
      const rec=document.createElement("button");rec.type="button";rec.className="btn btn-secondary";rec.textContent="🎙 Record voice note";
      const publish=document.createElement("button");publish.type="submit";publish.className="btn btn-primary";publish.textContent="Publish now";
      const draft=document.createElement("button");draft.type="button";draft.className="btn btn-secondary";draft.textContent="Save draft";
      const clear=document.createElement("button");clear.type="button";clear.className="btn btn-secondary";clear.textContent="Clear form";
      const status=document.createElement("p");status.setAttribute("role","status");
      form.append(makeField("Title",title),makeField("Post type",kind),makeField("Audience",audience),makeField("Message",body),makeField("Attach photo, video or audio",file),hint,rec,makeField("Schedule (optional)",schedule),publish,draft,clear,status);box.append(form);panelContent.append(box);
      let editId=null,keepMedia=null,voiceBlob=null,recorder=null,stream=null,chunks=[];
      const reset=()=>{form.reset();kind.value=typeFilter||"announcement";if(typeFilter==="announcement")kind.disabled=true;editId=null;keepMedia=null;voiceBlob=null;file.value="";schedule.value="";hint.textContent="Optional media: image, MP4/WebM video, audio file or voice note (max 100 MB).";publish.textContent="Publish now";};
      clear.onclick=()=>{reset();status.textContent="Form cleared.";};
      rec.onclick=async()=>{
        if(recorder?.state==="recording"){recorder.stop();rec.textContent="🎙 Record voice note";return;}
        try{
          if(!navigator.mediaDevices?.getUserMedia||typeof MediaRecorder==="undefined")throw Error("Voice recording is not supported here. Upload an audio file instead.");
          stream=await navigator.mediaDevices.getUserMedia({audio:true});const mime=["audio/webm;codecs=opus","audio/webm","audio/ogg"].find(x=>MediaRecorder.isTypeSupported?.(x));
          recorder=new MediaRecorder(stream,mime?{mimeType:mime}:undefined);chunks=[];
          recorder.ondataavailable=e=>{if(e.data?.size)chunks.push(e.data);};
          recorder.onstop=()=>{voiceBlob=new Blob(chunks,{type:recorder.mimeType||"audio/webm"});file.value="";hint.textContent="Voice note recorded ("+Math.ceil(voiceBlob.size/1024)+" KB); it will upload when saved.";stream?.getTracks().forEach(t=>t.stop());stream=null;};
          recorder.start();rec.textContent="■ Stop recording";status.textContent="Recording… press Stop when finished.";
        }catch(e){status.textContent=e.message;status.style.color="#b42318";}
      };
      async function save(publishNow){
        publish.disabled=true;draft.disabled=true;status.style.color="";status.textContent="Saving…";
        try{
          let media_url=keepMedia?.media_url||null,media_type=keepMedia?.media_type||null,media_name=keepMedia?.media_name||null;
          const upload=voiceBlob?new File([voiceBlob],"voice-note-"+Date.now()+".webm",{type:voiceBlob.type}):(file.files?.[0]||null);
          if(upload){
            if(upload.size>100*1024*1024)throw Error("Attachment exceeds 100 MB.");
            if(!/^(image\/(jpeg|png|webp|gif)|video\/(mp4|webm)|audio\/(mpeg|mp4|ogg|webm|wav))$/i.test(upload.type))throw Error("Unsupported media type. Use an image, MP4/WebM video or supported audio.");
            const safe=upload.name.replace(/[^a-zA-Z0-9._-]/g,"_").slice(-100),path=user.id+"/"+Date.now()+"-"+safe;
            const up=await supabaseClient.storage.from("rseen-community-media").upload(path,upload,{contentType:upload.type,upsert:false});if(up.error)throw up.error;
            media_url=supabaseClient.storage.from("rseen-community-media").getPublicUrl(path).data.publicUrl;media_type=upload.type;media_name=upload.name;
          }
          const scheduled_at=schedule.value?new Date(schedule.value).toISOString():null;
          const row={content_type:kind.value,title:title.value.trim(),body:body.value.trim(),audience:audience.value,media_url,media_type,media_name,scheduled_at,is_published:!!publishNow,published_at:publishNow?new Date().toISOString():null,updated_at:new Date().toISOString()};
          if(!row.title)throw Error("Enter a title.");
          let result;
          if(editId)result=await supabaseClient.from("rseen_community_posts").update(row).eq("id",editId).select("id").single();
          else result=await supabaseClient.from("rseen_community_posts").insert({...row,created_by:user.id}).select("id").single();
          if(result.error)throw result.error;
          status.style.color="#137547";status.textContent=publishNow?(scheduled_at&&new Date(scheduled_at)>new Date()?"Post scheduled.":"Post published."):"Draft saved.";
          reset();await load();
        }catch(e){status.style.color="#b42318";status.textContent="Save failed: "+(e.message||"Unknown error");}
        finally{publish.disabled=false;draft.disabled=false;}
      }
      form.onsubmit=e=>{e.preventDefault();save(true);};draft.onclick=()=>save(false);
      const list=document.createElement("div");list.style.marginTop="16px";panelContent.append(list);
      async function load(){
        list.textContent="Loading posts…";let q=supabaseClient.from("rseen_community_posts").select("*").order("created_at",{ascending:false}).limit(100);if(typeFilter)q=q.eq("content_type",typeFilter);
        const r=await q;list.innerHTML="";if(r.error){list.textContent="Could not load posts: "+r.error.message;return;}if(!r.data?.length){list.textContent="No posts yet.";return;}
        r.data.forEach(item=>{
          const card=document.createElement("article");card.className="admin-record-card";const h=document.createElement("h4");h.textContent=item.title;const p=document.createElement("p");p.textContent=item.body||"";const meta=document.createElement("small");meta.textContent=item.content_type+" · "+item.audience+" · "+(item.is_published?"Published":"Draft")+(item.scheduled_at?" · Scheduled "+new Date(item.scheduled_at).toLocaleString():"");card.append(h,p,meta);attachMedia(card,item);
          const edit=document.createElement("button");edit.type="button";edit.className="btn btn-secondary";edit.textContent="Edit";edit.onclick=()=>{editId=item.id;title.value=item.title;kind.value=item.content_type;audience.value=item.audience;body.value=item.body||"";schedule.value=item.scheduled_at?new Date(item.scheduled_at).toISOString().slice(0,16):"";keepMedia=item.media_url?{media_url:item.media_url,media_type:item.media_type,media_name:item.media_name}:null;hint.textContent=keepMedia?"Existing attachment retained unless replaced.":"No attachment.";publish.textContent=item.is_published?"Update post":"Publish now";box.scrollIntoView({behavior:"smooth",block:"start"});};
          const del=document.createElement("button");del.type="button";del.className="btn btn-secondary";del.textContent="Delete";del.onclick=async()=>{if(!confirm("Delete this post?"))return;const d=await supabaseClient.from("rseen_community_posts").delete().eq("id",item.id);if(d.error)meta.textContent="Delete failed: "+d.error.message;else card.remove();};
          card.append(edit,del);list.append(card);
        });
      }
      await load();
    }else{
      const list=document.createElement("div");panelContent.append(list);list.textContent="Loading posts…";
      let q=supabaseClient.from("rseen_community_posts").select("id,content_type,title,body,audience,media_url,media_type,media_name,scheduled_at,published_at,created_at").eq("is_published",true).or("audience.eq.all,audience.eq.students").order("published_at",{ascending:false}).limit(100);
      if(typeFilter)q=q.eq("content_type",typeFilter);
      const [posts,legacy]=await Promise.all([q,typeFilter==="announcement"?supabaseClient.from("notifications").select("id,recipient_id,title,message,category,is_read,created_at").or("recipient_id.is.null,recipient_id.eq."+user.id).order("created_at",{ascending:false}).limit(100):Promise.resolve({data:[],error:null})]);
      list.innerHTML="";if(posts.error){list.textContent="Could not load posts: "+posts.error.message;return;}
      const items=posts.data||[];(legacy.data||[]).forEach(n=>items.push({id:"legacy-"+n.id,content_type:"announcement",title:n.title,body:n.message,created_at:n.created_at,legacy:n}));
      items.sort((a,b)=>new Date(b.published_at||b.created_at)-new Date(a.published_at||a.created_at));
      if(!items.length){list.textContent="No published posts yet.";return;}
      items.forEach(item=>{
        const card=document.createElement("article");card.className="admin-record-card";const h=document.createElement("h4");h.textContent=item.title;const p=document.createElement("p");p.textContent=item.body||"";const meta=document.createElement("small");meta.textContent=(item.content_type||"announcement")+" · "+new Date(item.published_at||item.created_at).toLocaleString();card.append(h,p,meta);attachMedia(card,item);
        if(item.legacy&&!item.legacy.is_read&&item.legacy.recipient_id){const mark=document.createElement("button");mark.type="button";mark.className="btn btn-secondary";mark.textContent="Mark as read";mark.onclick=async()=>{const x=await supabaseClient.from("notifications").update({is_read:true}).eq("id",item.legacy.id).eq("recipient_id",user.id);if(x.error)meta.textContent="Could not mark read: "+x.error.message;else{meta.textContent+=" · Read";mark.remove();}};card.append(mark);}
        list.append(card);
      });
    }
  }

async function renderStudentNotificationsPanel() {
    if(await getPlatformSetting("announcements_enabled",true)===false)return renderMessage("RSEEN announcements are temporarily paused.");
    const auth=await supabaseClient.auth.getSession(),user=auth.data.session?.user;
    if(!user)return renderAuthPanel("student");
    panelContent.innerHTML="<p>Loading your notifications…</p>";
    const result=await supabaseClient.from("notifications").select("id,recipient_id,title,message,category,is_read,created_at").or("recipient_id.is.null,recipient_id.eq."+user.id).order("created_at",{ascending:false}).limit(100);
    panelContent.innerHTML="";
    const heading=document.createElement("h3");heading.textContent="Notifications & Announcements";panelContent.append(heading);
    if(result.error){renderMessage("Notifications could not be loaded: "+result.error.message);return;}
    if(!result.data?.length){panelContent.append(document.createTextNode("There are no announcements yet."));return;}
    result.data.forEach(item=>{
      const card=document.createElement("section");card.className="admin-record-card";
      const title=document.createElement("h4");title.textContent=item.title;
      const message=document.createElement("p");message.textContent=item.message;
      const meta=document.createElement("small");meta.textContent=item.category+" · "+new Date(item.created_at).toLocaleString()+(item.is_read?" · Read":" · Unread");
      card.append(title,message,meta);
      if(!item.is_read&&item.recipient_id!==null){
        const mark=document.createElement("button");mark.type="button";mark.className="btn btn-secondary";mark.textContent="Mark as read";
        mark.onclick=async()=>{mark.disabled=true;const saved=await supabaseClient.from("notifications").update({is_read:true}).eq("id",item.id).eq("recipient_id",user.id);if(saved.error){meta.textContent="Could not mark as read: "+saved.error.message;mark.disabled=false;}else{meta.textContent=item.category+" · Read";mark.remove();}};
        card.append(mark);
      }
      panelContent.append(card);
    });
  }


  async function renderAdminPaymentPanel() {
    const {data:bank,error:bankError}=await supabaseClient.from("payment_bank_details").select("*").eq("id",true).maybeSingle();
    if(bankError)return renderMessage("Unable to load bank details: "+bankError.message);
    panelContent.innerHTML="";
    const intro=document.createElement("p");intro.textContent="Manage the official bank account and review every student payment message and receipt.";panelContent.append(intro);
    const form=document.createElement("form");form.className="auth-form admin-record-card";
    form.innerHTML='<div class="form-field"><label>Bank name</label><input id="rseen-bank-name" required maxlength="100"></div><div class="form-field"><label>Account name</label><input id="rseen-bank-account-name" required maxlength="120"></div><div class="form-field"><label>Account number</label><input id="rseen-bank-account-number" required inputmode="numeric" pattern="[0-9]{10}" maxlength="10"></div><div class="form-field"><label>Payment instructions</label><textarea id="rseen-bank-instructions" rows="3" maxlength="1000"></textarea></div><button class="btn btn-primary" type="submit">Save bank details</button><p id="rseen-bank-status" role="status"></p>';
    form.querySelector("#rseen-bank-name").value=bank?.bank_name||"";form.querySelector("#rseen-bank-account-name").value=bank?.account_name||"";form.querySelector("#rseen-bank-account-number").value=bank?.account_number||"";form.querySelector("#rseen-bank-instructions").value=bank?.payment_instructions||"After transfer, upload a clear receipt image and send a payment message.";
    form.onsubmit=async e=>{e.preventDefault();const btn=form.querySelector("button"),status=form.querySelector("#rseen-bank-status");btn.disabled=true;status.textContent="Saving…";const user=await supabaseClient.auth.getUser();const saved=await supabaseClient.from("payment_bank_details").upsert({id:true,bank_name:form.querySelector("#rseen-bank-name").value.trim(),account_name:form.querySelector("#rseen-bank-account-name").value.trim(),account_number:form.querySelector("#rseen-bank-account-number").value.trim(),payment_instructions:form.querySelector("#rseen-bank-instructions").value.trim(),updated_by:user.data.user.id,updated_at:new Date().toISOString()},{onConflict:"id"});status.textContent=saved.error?"Could not save: "+saved.error.message:"Bank details saved.";btn.disabled=false;};
    panelContent.append(form);const divider=document.createElement("hr");panelContent.append(divider);const heading=document.createElement("h3");heading.textContent="Student payment messages & receipts";panelContent.append(heading);const refreshPayments=document.createElement("button");refreshPayments.type="button";refreshPayments.className="btn btn-secondary";refreshPayments.textContent="Refresh student submissions";refreshPayments.onclick=async()=>{refreshPayments.disabled=true;refreshPayments.textContent="Refreshing…";await renderAdminPaymentPanel();};panelContent.append(refreshPayments);
    const response=await supabaseClient.from("payments").select("id,student_id,session_id,amount_ngn,provider_reference,proof_url,status,rejection_reason,student_message,created_at").order("created_at",{ascending:false}).limit(200);
    if(response.error){const p=document.createElement("p");p.textContent="Unable to load payments: "+response.error.message;panelContent.append(p);return;}
    if(!response.data.length){panelContent.append(document.createTextNode("No student payment submissions yet."));return;}
    const ids=[...new Set(response.data.map(x=>x.student_id))];const [names,students]=await Promise.all([supabaseClient.from("profiles").select("id,full_name,phone,avatar_url,account_status").in("id",ids),supabaseClient.rpc("admin_list_rseen_students")]);
    const nameMap=new Map((names.data||[]).map(x=>[x.id,x]));const studentMap=new Map((students.data||[]).map(x=>[x.user_id,x]));
    for(const payment of response.data){const card=document.createElement("section");card.className="admin-record-card";const profile=nameMap.get(payment.student_id)||{};const student=studentMap.get(payment.student_id)||{};const h=document.createElement("h4");h.textContent=profile.full_name||student.email||"Student";card.append(h);
      const p=document.createElement("p");p.textContent=(student.email||"No email")+" · "+(student.student_code||"No student code")+" · "+(student.class_level||"Class not set")+" · ₦"+Number(payment.amount_ngn).toLocaleString("en-NG");card.append(p);const submitted=document.createElement("p");submitted.textContent="Submitted: "+new Date(payment.created_at).toLocaleString("en-NG");card.append(submitted);
      const state=document.createElement("p");state.textContent="Payment status: "+payment.status.toUpperCase()+" · Account: "+(profile.account_status||"active");card.append(state);
      if(payment.student_message){const msg=document.createElement("p");msg.textContent="Student message: "+payment.student_message;card.append(msg);}
      if(payment.provider_reference){const ref=document.createElement("p");ref.textContent="Transfer reference: "+payment.provider_reference;card.append(ref);}
      if(payment.proof_url){const signed=await supabaseClient.storage.from("rseen-payment-receipts").createSignedUrl(payment.proof_url,300);if(!signed.error){const link=document.createElement("a");link.href=signed.data.signedUrl;link.target="_blank";link.rel="noopener noreferrer";link.textContent="Open receipt image";card.append(link);const img=document.createElement("img");img.src=signed.data.signedUrl;img.alt="Student payment receipt";img.style.maxWidth="min(100%,420px)";img.style.display="block";img.style.marginTop="10px";card.append(img);}else{const receiptError=document.createElement("p");receiptError.textContent="Receipt image could not be opened: "+signed.error.message;card.append(receiptError);}}
      if(payment.rejection_reason){const why=document.createElement("p");why.textContent="Rejection reason: "+payment.rejection_reason;card.append(why);}
      if(payment.status==="pending"){const actions=document.createElement("div");actions.className="admin-action-row";for(const decision of ["confirmed","rejected"]){const btn=document.createElement("button");btn.type="button";btn.className="btn btn-primary";btn.textContent=decision==="confirmed"?"Confirm payment & open account":"Reject receipt";btn.onclick=async()=>{let reason=null;if(decision==="rejected"){reason=window.prompt("Enter the reason for rejecting this receipt:");if(reason===null)return;if(!reason.trim()){window.alert("A rejection reason is required.");return;}}if(decision==="confirmed"&&!String(payment.provider_reference||"").trim()){window.alert("This payment has no bank transaction reference. Ask the student to provide the reference before approval.");return;}if(decision==="confirmed"&&!window.confirm("SECURITY CHECK: Have you personally checked the official bank app or bank statement and confirmed that the actual ₦"+Number(payment.amount_ngn).toLocaleString("en-NG")+" credit has settled into the RSEEN account, and that this reference is not already used? Do not approve based on a screenshot or SMS alone."))return;actions.querySelectorAll("button").forEach(b=>b.disabled=true);state.textContent="Saving decision…";const result=await supabaseClient.rpc("admin_review_rseen_payment",{p_payment_id:payment.id,p_decision:decision,p_reason:reason,p_bank_credit_verified:decision==="confirmed"});if(result.error){state.textContent="Decision not saved: "+result.error.message;actions.querySelectorAll("button").forEach(b=>b.disabled=false);}else{payment.status=decision;profile.account_status=decision==="confirmed"?"active":profile.account_status;state.textContent="Payment "+decision+". Student account "+(decision==="confirmed"?"is now open.":"was not changed.") ;actions.remove();}};actions.append(btn);}card.append(actions);}
      panelContent.append(card);
    }
  }

    async function renderStudentPaymentPanel() {
    if(await getPlatformSetting("payments_enabled",true)===false)return renderMessage("The RSEEN payment service is temporarily paused. Please check again later.");
    const auth=await supabaseClient.auth.getSession(),user=auth.data.session?.user;if(!user)return renderAuthPanel("student");panelContent.innerHTML="<p>Loading payment details…</p>";
    const studentCountry=await supabaseClient.from("student_profiles").select("country_of_study,nationality").eq("user_id",user.id).maybeSingle();
    if(studentCountry.error)return renderMessage("Unable to verify your country profile: "+studentCountry.error.message);
    const country=studentCountry.data?.country_of_study||studentCountry.data?.nationality||"Nigeria";
    if(country!=="Nigeria"){panelContent.innerHTML="";const title=document.createElement("h3");title.textContent="Local payment setup is coming";const note=document.createElement("p");note.textContent="RSEEN welcomes students from "+country+". We are preparing a supported local payment method and the correct local subscription price. Nigerian naira bank details are not available for your country, so please do not make a transfer to a Nigerian account.";panelContent.append(title,note);return;}
    const [bankRes,sessionRes,payRes]=await Promise.all([supabaseClient.from("payment_bank_details").select("bank_name,account_name,account_number,payment_instructions").eq("id",true).maybeSingle(),supabaseClient.from("monthly_sessions").select("id,title,monthly_fee_ngn,starts_on,ends_on").eq("status","active").order("starts_on",{ascending:false}).limit(1).maybeSingle(),supabaseClient.from("payments").select("id,session_id,amount_ngn,status,rejection_reason,created_at").eq("student_id",user.id).order("created_at",{ascending:false}).limit(10)]);
    if(bankRes.error||sessionRes.error||payRes.error)return renderMessage("Unable to load payment information: "+(bankRes.error||sessionRes.error||payRes.error).message);
    panelContent.innerHTML="";const session=sessionRes.data,bank=bankRes.data;const title=document.createElement("h3");title.textContent="RSEEN Monthly Payment";panelContent.append(title);if(!session){const p=document.createElement("p");p.textContent="There is currently no active monthly payment session.";panelContent.append(p);return;}
    const fee=document.createElement("p");fee.textContent=session.title+" · Amount due: ₦"+Number(session.monthly_fee_ngn).toLocaleString("en-NG");panelContent.append(fee);
    const bankCard=document.createElement("section");bankCard.className="admin-record-card";const bh=document.createElement("h4");bh.textContent="Official RSEEN Bank Account";bankCard.append(bh);
    if(bank?.bank_name&&bank?.account_name&&bank?.account_number){for(const [label,value] of [["Bank",bank.bank_name],["Account name",bank.account_name],["Account number",bank.account_number]]){const p=document.createElement("p"),b=document.createElement("strong");b.textContent=label+": ";p.append(b,document.createTextNode(value));bankCard.append(p);}const copy=document.createElement("button");copy.type="button";copy.className="btn btn-secondary";copy.textContent="Copy Account Number";copy.onclick=async()=>{try{await navigator.clipboard.writeText(bank.account_number);copy.textContent="Copied";}catch(_){copy.textContent=bank.account_number;}};bankCard.append(copy);const ins=document.createElement("p");ins.textContent=bank.payment_instructions||"After payment, upload a clear receipt image below for administrator verification.";bankCard.append(ins);}else{const missing=document.createElement("p");missing.textContent="The administrator has not added bank account details yet. Please check again later.";bankCard.append(missing);}panelContent.append(bankCard);
    const latest=(payRes.data||[]).find(p=>p.status==="pending"&&p.session_id===session.id),rejected=(payRes.data||[]).find(p=>p.status==="rejected"&&p.session_id===session.id),confirmed=(payRes.data||[]).find(p=>p.status==="confirmed"&&p.session_id===session.id);
    const form=document.createElement("form");form.className="auth-form";const h=document.createElement("h4");h.textContent="Submit your payment receipt";const note=document.createElement("p");note.textContent="After transferring ₦"+Number(session.monthly_fee_ngn).toLocaleString("en-NG")+", enter the transaction reference shown in your bank transaction details and upload your receipt. A screenshot alone never confirms payment. Your subscription remains pending until the actual bank credit is verified.";
    const file=document.createElement("input");file.type="file";file.accept="image/jpeg,image/png,image/webp";file.required=true;const fileLabel=document.createElement("label");fileLabel.textContent="Receipt image (JPG, PNG or WEBP; maximum 8 MB)";fileLabel.append(file);const ref=document.createElement("input");ref.maxLength=120;ref.required=true;const refLabel=document.createElement("label");refLabel.textContent="Bank transaction reference (required — copy from your bank transaction details)";refLabel.append(ref);const message=document.createElement("textarea");message.rows=3;message.maxLength=1000;message.placeholder="Write a short message to the RSEEN administrator confirming that you have paid…";const messageLabel=document.createElement("label");messageLabel.textContent="Message to administrator (optional)";messageLabel.append(message);const btn=document.createElement("button");btn.type="submit";btn.className="btn btn-primary";btn.textContent="Upload Receipt for Verification";const status=document.createElement("p");status.setAttribute("role","status");status.setAttribute("aria-live","polite");
    if(latest){status.textContent="Your receipt has already been submitted and is awaiting administrator review.";file.disabled=ref.disabled=btn.disabled=true;}if(confirmed){status.textContent="Your payment for this session has been approved. No further payment is required.";file.disabled=ref.disabled=btn.disabled=true;}if(rejected){const why=document.createElement("p");why.textContent="Your previous receipt was rejected. Reason: "+(rejected.rejection_reason||"Please upload a clearer or correct receipt.");form.append(why);}if(!bank?.account_number)file.disabled=ref.disabled=btn.disabled=true;
    form.append(h,note,fileLabel,refLabel,messageLabel,btn,status);panelContent.append(form);
    form.onsubmit=async e=>{e.preventDefault();const img=file.files?.[0];if(!img)return;if(!["image/jpeg","image/png","image/webp"].includes(img.type)||img.size>8*1024*1024){status.textContent="Choose a JPG, PNG or WEBP image no larger than 8 MB.";return;}btn.disabled=true;status.textContent="Uploading your receipt…";const ext=img.type==="image/png"?"png":img.type==="image/webp"?"webp":"jpg",path=user.id+"/"+session.id+"/"+Date.now()+"."+ext;const upload=await supabaseClient.storage.from("rseen-payment-receipts").upload(path,img,{contentType:img.type,upsert:false});if(upload.error){status.textContent="Receipt upload failed: "+upload.error.message;btn.disabled=false;return;}const saved=await supabaseClient.from("payments").insert({student_id:user.id,session_id:session.id,amount_ngn:session.monthly_fee_ngn,provider:"manual",provider_reference:ref.value.trim()||null,student_message:message.value.trim()||null,proof_url:path,status:"pending"}).select("id").single();if(saved.error){await supabaseClient.storage.from("rseen-payment-receipts").remove([path]);status.textContent="Your receipt could not be sent to the administrator: "+saved.error.message+" Please try again.";btn.disabled=false;return;}status.textContent="Receipt sent successfully to RSEEN for administrator review. Your payment is pending verification.";file.disabled=ref.disabled=btn.disabled=true;};
    const history=document.createElement("section");history.style.marginTop="24px";const ht=document.createElement("h4");ht.textContent="Payment history";history.append(ht);if(!payRes.data?.length){const p=document.createElement("p");p.textContent="No previous payment submissions.";history.append(p);}else payRes.data.forEach(p=>{const row=document.createElement("p");row.textContent="₦"+Number(p.amount_ngn).toLocaleString("en-NG")+" — "+p.status.toUpperCase()+(p.rejection_reason?" — "+p.rejection_reason:"");history.append(row);});panelContent.append(history);
  }
  const ADMIN_PANEL_DESCRIPTIONS = {
    overview:"A live command centre for platform health, student activity and items needing attention.",
    profile:"Manage your administrator identity, preferences, security and recent activity.",
    students:"Find student records, review class details and manage account access safely.",
    levels:"Maintain academic levels, subject catalogues and monthly subject offerings.",
    assignments:"Create, review and publish assignment activities for the active session.",
    tests:"Manage test activities, question readiness and student availability.",
    examinations:"Manage examination activities and confirm assessment readiness before release.",
    "question-bank":"Create and review questions, protect answer keys and approve content before publication.",
    "add-leader":"Create an official RSEEN leadership profile with role, biography and supporting media.",
    "edit-leader":"Keep published leadership profiles accurate and up to date.",
    courses:"Organise learning resources, lessons and course materials for students.",
    results:"Review marks, weighted performance, final results and monthly rankings.",
    "assessment-rules":"Check the assessment structure, marking weights, activity counts and deadlines.",
    "academic-calendar":"View and manage monthly academic sessions, published dates and deadlines.",
    "result-appeals":"Submit or review a formal appeal against a finalized result.",
    "audit-centre":"Inspect protected system activity and security records.",
    "academic-calendar":"Publish monthly sessions, verify opening and closing dates and record approved extensions.",
    "result-appeals":"Review result challenges fairly and record the evidence, decision and student notification.",
    "audit-centre":"Investigate important platform activity using protected, read-only audit records.",
    rewards:"Manage reward eligibility, awards and payout progress.",
    scholarships:"Review scholarship opportunities and make traceable application decisions.",
    certificates:"Review certificate records and manage certificate status.",
    subscription:"Manage bank transfer instructions, payment receipts and approval decisions.",
    sessions:"Create and manage monthly academic sessions and their availability.",
    "external-exam-preparation":"Organise WAEC, NECO, JAMB, BECE and other examination preparation resources.",
    announcements:"Publish clear, relevant notices for students and the RSEEN community.",
    complaints:"Track student support requests and update resolution status.",
    schools:"Manage school partners and CBT centre information.",
    staff:"Review administrator roles and authorised staff membership.",
    security:"Review administrator audit activity and available security events.",
    settings:"Manage platform configuration and published website information."
  };

  function decorateAdminPanel(panel) {
    if (panel.id === "overview") return;
    if (!panelContent || panelContent.querySelector("[data-admin-panel-banner]")) return;
    const banner = document.createElement("section");
    banner.className = "admin-panel-banner";
    banner.setAttribute("data-admin-panel-banner", "true");
    const copy = document.createElement("div");
    copy.className = "admin-panel-banner-copy";
    const eyebrow = document.createElement("span");
    eyebrow.className = "admin-panel-eyebrow";
    eyebrow.textContent = "RSEEN ADMINISTRATION";
    const heading = document.createElement("h3");
    heading.textContent = panel.title;
    const description = document.createElement("p");
    description.textContent = ADMIN_PANEL_DESCRIPTIONS[panel.id] || "Manage this area of the RSEEN platform using the secure administrator workspace.";
    copy.append(eyebrow, heading, description);
    const actions = document.createElement("div");
    actions.className = "admin-panel-banner-actions";
    if (panel.id !== "overview") {
      const overview = document.createElement("button");
      overview.type = "button";
      overview.className = "btn btn-secondary";
      overview.textContent = "Overview";
      overview.addEventListener("click", () => {
        const target = PORTALS.admin.panels.find(item => item.id === "overview");
        if (target) selectPanel(target);
      });
      const refresh = document.createElement("button");
      refresh.type = "button";
      refresh.className = "btn btn-secondary";
      refresh.textContent = "Refresh panel";
      refresh.setAttribute("aria-label", "Reload " + panel.title + " from the RSEEN database");
      refresh.addEventListener("click", async () => {
        refresh.disabled = true;
        refresh.textContent = "Refreshing…";
        try { await selectPanel(panel); }
        finally { refresh.disabled = false; refresh.textContent = "Refresh panel"; }
      });
      const print = document.createElement("button");
      print.type = "button";
      print.className = "btn btn-secondary";
      print.textContent = "Print";
      print.addEventListener("click", () => window.print());
      actions.append(overview, refresh);
      if (["profile","certificates"].includes(panel.id)) actions.append(print);
    }
    banner.append(copy, actions);
    panelContent.insertBefore(banner, panelContent.firstChild);
  }

    async function renderAdminMonthlyPerformancePanel(){
    panelContent.innerHTML="<p>Loading monthly results...</p>";
    const students=await supabaseClient.rpc("admin_list_rseen_students");
    const sessions=await supabaseClient.from("monthly_sessions").select("id,title").order("starts_on",{ascending:false}).limit(100);
    if(students.error||sessions.error){renderMessage("Monthly results could not load.");return;}
    panelContent.innerHTML="";
    const heading=document.createElement("h3");heading.textContent="All Students — Monthly Performance";
    const month=document.createElement("select");
    sessions.data.forEach(x=>{const o=document.createElement("option");o.value=x.id;o.textContent=x.title;month.append(o);});
    const level=document.createElement("select");
    ["All classes","JSS 1","JSS 2","JSS 3","SSS 1","SSS 2","SSS 3"].forEach((x,i)=>{const o=document.createElement("option");o.value=i?x:"";o.textContent=x;level.append(o);});
    const search=document.createElement("input");search.type="search";search.className="rseen-monthly-performance-search";search.placeholder="Search by student's full name or student ID…";search.setAttribute("aria-label","Search monthly results by student's full name or student ID");
    const status=document.createElement("p");const list=document.createElement("div");
    panelContent.append(heading,month,level,search,status,list);
    const names=new Map(students.data.map(x=>[x.user_id,x]));
    async function draw(){
      list.innerHTML="";
      const r=await supabaseClient.from("student_results").select("student_id,session_id,assignment_percent,test_percent,examination_percent,course_percent,overall_percent,grading_scheme,position,level_position,rating_band,monthly_sessions(title)").eq("session_id",month.value).eq("finalized",true).order("position").limit(1000);
      if(r.error){status.textContent=r.error.message;return;}
      const q=search.value.toLowerCase();
      const rows=r.data.filter(x=>{const n=names.get(x.student_id)||{};return(!level.value||n.class_level===level.value)&&(!q||[n.full_name,n.student_code].join(" ").toLowerCase().includes(q));});
      status.textContent=rows.length+" finalised results.";
      rows.forEach(row=>{
        const n=names.get(row.student_id)||{};const card=document.createElement("section");card.className="student-result-card";
        const h=document.createElement("h3");h.textContent=(n.full_name||"Student")+" · "+(n.student_code||"");
        const p=document.createElement("p");p.textContent=(n.class_level||"")+(n.department?" · "+n.department:"")+" · "+(row.monthly_sessions?.title||"");
        const score=document.createElement("strong");score.textContent=Number(row.overall_percent).toFixed(2)+"% · "+(row.rating_band||"")+" · Overall #"+(row.position||"—");
        const weights=document.createElement("p");weights.textContent=(row.grading_scheme==="tests-25-examinations-70-courses-5"?"Tests "+row.test_percent+"% × 25% = "+(Number(row.test_percent||0)*.25).toFixed(2)+" points | Examinations "+row.examination_percent+"% × 70% = "+(Number(row.examination_percent||0)*.70).toFixed(2)+" points | Courses "+row.course_percent+"% × 5% = "+(Number(row.course_percent||0)*.05).toFixed(2)+" points":"Assignments "+row.assignment_percent+"% × 15% = "+(Number(row.assignment_percent||0)*.15).toFixed(2)+" points | Tests "+row.test_percent+"% × 20% = "+(Number(row.test_percent||0)*.20).toFixed(2)+" points | Examinations "+row.examination_percent+"% × 60% = "+(Number(row.examination_percent||0)*.60).toFixed(2)+" points | Courses "+row.course_percent+"% × 5% = "+(Number(row.course_percent||0)*.05).toFixed(2)+" points");
        const actions=document.createElement("div");actions.className="admin-action-row";
        const detail=document.createElement("button");detail.type="button";detail.className="btn btn-secondary";detail.textContent="View marked activities";
        const csv=document.createElement("button");csv.type="button";csv.className="btn btn-primary";csv.textContent="Download detailed score sheet";
        const certificate=document.createElement("button");certificate.type="button";certificate.className="btn btn-secondary";certificate.textContent="Issue / Download Certificate";
        const msg=document.createElement("p");msg.setAttribute("role","status");
        const box=document.createElement("section");box.className="admin-record-card";box.hidden=true;
        detail.onclick=async()=>{if(!box.hidden){box.hidden=true;return;}detail.disabled=true;box.hidden=false;box.textContent="Loading activity marks…";try{const rows=await getMonthlyActivityMarkRows(row.student_id,row.session_id);box.innerHTML="";rows.forEach(x=>{const line=document.createElement("p");line.textContent=x.activity.title+" · "+x.activity.activity_type+" · "+(x.submission?String(x.submission.score??"Not marked")+" / "+String(x.activity.max_score??"—")+" · "+x.submission.status:"Not submitted");box.append(line);if(x.submission?.examiner_feedback){const fb=document.createElement("small");fb.textContent="Feedback: "+x.submission.examiner_feedback;box.append(fb);}});}catch(e){box.textContent="Could not load marks: "+e.message;}finally{detail.disabled=false;}};
        csv.onclick=async()=>{csv.disabled=true;try{const rows=await getMonthlyActivityMarkRows(row.student_id,row.session_id);exportMonthlyScoreCSV(row,n.full_name||n.student_code||"Student",rows);}catch(e){msg.textContent="Download failed: "+e.message;}finally{csv.disabled=false;}};
        certificate.onclick=async()=>{certificate.disabled=true;msg.textContent="Issuing certificate from the approved result…";try{const issued=await supabaseClient.rpc("admin_generate_rseen_certificate",{p_student_id:row.student_id,p_session_id:row.session_id});if(issued.error)throw issued.error;const leader=await supabaseClient.from("leadership_profiles").select("position_title,appointed_on").eq("student_user_id",row.student_id).eq("profile_category","excos").eq("is_published",true).order("appointed_on",{ascending:false}).limit(1).maybeSingle();if(leader.error)throw leader.error;const data={...issued.data,full_name:n.full_name||issued.data.full_name,student_code:n.student_code||issued.data.student_code,class_level:n.class_level||issued.data.class_level,department:n.department||issued.data.department,school_name:n.school_name||issued.data.school_name,session_title:row.monthly_sessions?.title||issued.data.session_title,score_percent:row.overall_percent,rating_band:row.rating_band,position:row.position,is_leader:!!leader.data,leadership_position:leader.data?.position_title||null,appointed_on:leader.data?.appointed_on||null};await downloadRseenDocument("certificate",data,certificate,msg);}catch(e){msg.textContent="Certificate could not be downloaded: "+e.message;certificate.disabled=false;}};
        actions.append(detail,csv,certificate);card.append(h,p,score,weights,actions,msg,box);list.append(card);
      });
    }
    month.onchange=draw;level.onchange=draw;search.oninput=draw;
    if(sessions.data.length){month.value=sessions.data[0].id;await draw();}else status.textContent="No monthly sessions.";
  }


  async function renderRseenLearningChat(isAdmin=false) {
    const auth=await supabaseClient.auth.getSession(),user=auth.data?.session?.user;
    if(!user)return renderAuthPanel(isAdmin?"admin":"student");
    panelContent.innerHTML="";
    const staffRes=await supabaseClient.from("rseen_chat_staff").select("staff_role,display_name").eq("user_id",user.id).maybeSingle();
    const studentRes=await supabaseClient.from("student_profiles").select("user_id").eq("user_id",user.id).maybeSingle();
    let role=isAdmin?"admin":staffRes.data?.staff_role||(studentRes.data?"student":null);
    if(!role){renderMessage("Your account is not authorised to join the RSEEN Learning Community.");return;}
    const heading=document.createElement("h3");heading.textContent="RSEEN Learning Community";panelContent.append(heading);
    const intro=document.createElement("p");intro.textContent="Ask questions, share explanations and learn respectfully. Never post passwords, phone numbers, home addresses or private information.";panelContent.append(intro);
    if(isAdmin){
      const staffBox=document.createElement("section");staffBox.className="admin-record-card";
      const staffTitle=document.createElement("h4");staffTitle.textContent="Verify teachers and RSEEN leaders";
      const staffNote=document.createElement("p");staffNote.textContent="Enter the account user ID from the student/account records, choose the role and save. Only verified accounts can post as teachers or leaders.";
      const staffForm=document.createElement("form");staffForm.style.cssText="display:grid;gap:8px";
      const uid=document.createElement("input");uid.required=true;uid.placeholder="Account user ID (UUID)";
      const staffName=document.createElement("input");staffName.maxLength=100;staffName.placeholder="Display name (optional)";
      const staffRole=document.createElement("select");[["teacher","Verified Teacher"],["leader","RSEEN Leader"]].forEach(([v,l])=>{const o=document.createElement("option");o.value=v;o.textContent=l;staffRole.append(o);});
      const staffSave=document.createElement("button");staffSave.type="submit";staffSave.className="btn btn-primary";staffSave.textContent="Verify account";
      const staffStatus=document.createElement("p");staffStatus.setAttribute("role","status");
      staffForm.append(uid,staffName,staffRole,staffSave,staffStatus);staffBox.append(staffTitle,staffNote,staffForm);
      const staffList=document.createElement("div");staffList.style.marginTop="10px";staffBox.append(staffList);panelContent.append(staffBox);
      async function loadStaff(){const r=await supabaseClient.from("rseen_chat_staff").select("user_id,staff_role,display_name,created_at").order("created_at",{ascending: false});staffList.innerHTML="";if(r.error){staffList.textContent="Could not load verified staff: "+r.error.message;return;}if(!r.data?.length){staffList.textContent="No additional teachers or leaders have been verified yet.";return;}r.data.forEach(person=>{const row=document.createElement("div");row.style.cssText="display:flex;gap:8px;align-items:center;justify-content:space-between;padding:8px 0;border-top:1px solid #e2e8f0";const label=document.createElement("span");label.textContent=(person.display_name||person.user_id.slice(0,8))+" · "+person.staff_role;const remove=document.createElement("button");remove.type="button";remove.className="btn btn-secondary";remove.textContent="Remove access";remove.onclick=async()=>{remove.disabled=true;const x=await supabaseClient.from("rseen_chat_staff").delete().eq("user_id",person.user_id);if(x.error){staffStatus.textContent="Could not remove access: "+x.error.message;remove.disabled=false;}else loadStaff();};row.append(label,remove);staffList.append(row);});}
      staffForm.onsubmit=async e=>{e.preventDefault();staffSave.disabled=true;staffStatus.textContent="Saving verified role…";const saved=await supabaseClient.from("rseen_chat_staff").upsert({user_id:uid.value.trim(),staff_role:staffRole.value,display_name:staffName.value.trim()||null,verified_by:user.id},{onConflict:"user_id"});staffStatus.textContent=saved.error?"Could not verify account: "+saved.error.message:"Account verified. The user can now join with the selected role.";staffSave.disabled=false;if(!saved.error){staffForm.reset();await loadStaff();}};
      await loadStaff();
      const reportsBox=document.createElement("section");reportsBox.className="admin-record-card";const reportsTitle=document.createElement("h4");reportsTitle.textContent="Reported messages";reportsBox.append(reportsTitle);const reportsList=document.createElement("div");reportsList.textContent="Loading reports…";reportsBox.append(reportsList);panelContent.append(reportsBox);
      const reports=await supabaseClient.from("rseen_chat_reports").select("id,message_id,reporter_id,reason,details,status,created_at").in("status",["open","reviewing"]).order("created_at",{ascending:false}).limit(100);reportsList.innerHTML="";
      if(reports.error)reportsList.textContent="Could not load reports: "+reports.error.message;
      else if(!reports.data?.length)reportsList.textContent="No open reports.";
      else for(const report of reports.data){const row=document.createElement("article");row.style.cssText="padding:10px 0;border-top:1px solid #e2e8f0";const summary=document.createElement("p");summary.textContent="Reason: "+report.reason+" · "+new Date(report.created_at).toLocaleString();const remove=document.createElement("button");remove.type="button";remove.className="btn btn-secondary";remove.textContent="Remove reported message";remove.onclick=async()=>{remove.disabled=true;const x=await supabaseClient.from("rseen_chat_messages").update({is_deleted:true}).eq("id",report.message_id);if(x.error){summary.textContent="Could not remove message: "+x.error.message;remove.disabled=false;}else{await supabaseClient.from("rseen_chat_reports").update({status:"resolved"}).eq("id",report.id);summary.textContent="Message removed and report resolved.";remove.remove();}};const dismiss=document.createElement("button");dismiss.type="button";dismiss.className="btn btn-secondary";dismiss.textContent="Dismiss report";dismiss.onclick=async()=>{const x=await supabaseClient.from("rseen_chat_reports").update({status:"dismissed"}).eq("id",report.id);if(x.error)summary.textContent="Could not update report: "+x.error.message;else row.remove();};row.append(summary,remove,dismiss);reportsList.append(row);}
    }

    const shell=document.createElement("section");shell.className="admin-record-card";shell.style.cssText="display:grid;gap:12px";
    const roomRow=document.createElement("div");roomRow.className="form-field";
    const roomLabel=document.createElement("label");roomLabel.textContent="Choose a discussion room";
    const roomSelect=document.createElement("select");roomSelect.setAttribute("aria-label","Discussion room");
    roomRow.append(roomLabel,roomSelect);
    const roomDescription=document.createElement("p");roomDescription.style.color="#64748b";
    const messages=document.createElement("div");messages.setAttribute("aria-live","polite");messages.style.cssText="display:flex;flex-direction:column;gap:10px;max-height:52vh;min-height:240px;overflow:auto;padding:8px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px";
    const form=document.createElement("form");form.style.cssText="display:grid;gap:9px";
    const composer=document.createElement("textarea");composer.rows=3;composer.maxLength=4000;composer.placeholder="Write a question or helpful explanation…";
    const attach=document.createElement("input");attach.type="file";attach.accept="image/jpeg,image/png,image/webp,image/gif,audio/webm,audio/ogg,audio/mpeg,audio/mp4,audio/wav,application/pdf,.docx,.pptx,.xlsx";
    const mediaHint=document.createElement("small");mediaHint.textContent="Attach an image, voice note or learning document (maximum 50 MB).";
    const controls=document.createElement("div");controls.style.cssText="display:flex;gap:8px;flex-wrap:wrap";
    const record=document.createElement("button");record.type="button";record.className="btn btn-secondary";record.textContent="🎙 Record voice note";
    const send=document.createElement("button");send.type="submit";send.className="btn btn-primary";send.textContent="Send message";
    const status=document.createElement("p");status.setAttribute("role","status");
    controls.append(record,send);form.append(composer,attach,mediaHint,controls,status);shell.append(roomRow,roomDescription,messages,form);panelContent.append(shell);
    let recorder=null,stream=null,chunks=[],voiceBlob=null,activeRoom=null,subscription=null,loading=false;
    const cleanup=()=>{try{if(subscription)supabaseClient.removeChannel(subscription);}catch(_){}stream?.getTracks().forEach(t=>t.stop());};
    window.addEventListener("pagehide",cleanup,{once:true});
    record.onclick=async()=>{
      if(recorder?.state==="recording"){recorder.stop();record.textContent="🎙 Record voice note";return;}
      try{
        if(!navigator.mediaDevices?.getUserMedia||typeof MediaRecorder==="undefined")throw Error("Voice recording is unavailable on this browser. You can attach an audio recording instead.");
        stream=await navigator.mediaDevices.getUserMedia({audio:true});
        const mime=["audio/webm;codecs=opus","audio/webm","audio/ogg"].find(x=>MediaRecorder.isTypeSupported?.(x));
        recorder=new MediaRecorder(stream,mime?{mimeType:mime}:undefined);chunks=[];
        recorder.ondataavailable=e=>{if(e.data?.size)chunks.push(e.data);};
        recorder.onstop=()=>{voiceBlob=new Blob(chunks,{type:recorder.mimeType||"audio/webm"});attach.value="";mediaHint.textContent="Voice note ready ("+Math.ceil(voiceBlob.size/1024)+" KB). Press Send message to upload it.";stream?.getTracks().forEach(t=>t.stop());stream=null;};
        recorder.start();record.textContent="■ Stop recording";status.textContent="Recording voice note…";
      }catch(e){status.textContent=e.message;status.style.color="#b42318";}
    };
    async function loadMessages(){
      if(!activeRoom||loading)return;loading=true;messages.textContent="Loading messages…";
      const result=await supabaseClient.from("rseen_chat_messages").select("id,room_id,sender_id,sender_role,message_text,attachment_path,attachment_type,attachment_name,created_at,is_deleted").eq("room_id",activeRoom.id).order("created_at",{ascending:true}).limit(100);
      messages.innerHTML="";
      if(result.error){messages.textContent="Messages could not be loaded: "+result.error.message;loading=false;return;}
      if(!result.data?.length){messages.textContent="No messages yet. Start the discussion with a helpful question.";}
      for(const item of result.data||[]){
        const card=document.createElement("article");card.style.cssText="background:white;border:1px solid #e2e8f0;border-radius:12px;padding:10px;max-width:100%";
        const meta=document.createElement("small");meta.style.color="#64748b";meta.textContent=(item.sender_id===user.id?"You":item.sender_id.slice(0,8))+" · "+item.sender_role+" · "+new Date(item.created_at).toLocaleString();
        const body=document.createElement("p");body.style.whiteSpace="pre-wrap";body.textContent=item.is_deleted?"[Message removed by an administrator]":(item.message_text||"");
        card.append(meta,body);
        if(item.attachment_path&&!item.is_deleted){
          const signed=await supabaseClient.storage.from("rseen-chat-attachments").createSignedUrl(item.attachment_path,3600);
          if(!signed.error){
            let media;
            if((item.attachment_type||"").startsWith("image/")){media=document.createElement("img");media.src=signed.data.signedUrl;media.alt=item.attachment_name||"Shared image";media.loading="lazy";media.style.cssText="max-width:100%;max-height:320px;border-radius:8px";}
            else if((item.attachment_type||"").startsWith("audio/")){media=document.createElement("audio");media.controls=true;media.src=signed.data.signedUrl;media.style.width="100%";}
            else {media=document.createElement("a");media.href=signed.data.signedUrl;media.target="_blank";media.rel="noopener noreferrer";media.textContent="Open attachment: "+(item.attachment_name||"Learning material");}
            card.append(media);
          }else{const unavailable=document.createElement("small");unavailable.textContent="Attachment unavailable.";card.append(unavailable);}
        }
        if(!item.is_deleted&&item.sender_id!==user.id){
          const report=document.createElement("button");report.type="button";report.className="btn btn-secondary";report.textContent="Report message";report.style.marginTop="8px";
          report.onclick=async()=>{const reason=window.prompt("Why are you reporting this message? (bullying, inappropriate content, spam, other)");if(!reason)return;const saved=await supabaseClient.from("rseen_chat_reports").insert({message_id:item.id,reporter_id:user.id,reason:reason.slice(0,120)});status.textContent=saved.error?"Report could not be sent: "+saved.error.message:"Report sent to RSEEN administrators for review.";};
          card.append(report);
        }
        messages.append(card);
      }
      messages.scrollTop=messages.scrollHeight;loading=false;
    }
    const rooms=await supabaseClient.from("rseen_chat_rooms").select("id,room_key,room_name,description,room_type").eq("is_active",true).order("room_type").order("room_name");
    if(rooms.error){renderMessage("Chat rooms could not be loaded: "+rooms.error.message);cleanup();return;}
    (rooms.data||[]).forEach(room=>{const opt=document.createElement("option");opt.value=room.id;opt.textContent=room.room_name;roomSelect.append(opt);});
    if(!rooms.data?.length){renderMessage("No discussion rooms are available yet.");cleanup();return;}
    async function changeRoom(){
      activeRoom=rooms.data.find(x=>x.id===roomSelect.value);roomDescription.textContent=activeRoom?.description||"";
      if(subscription){await supabaseClient.removeChannel(subscription);subscription=null;}
      await loadMessages();
      subscription=supabaseClient.channel("rseen-chat-"+activeRoom.id).on("postgres_changes",{event:"INSERT",schema:"public",table:"rseen_chat_messages",filter:"room_id=eq."+activeRoom.id},payload=>{if(payload.new.sender_id!==user.id)loadMessages();}).subscribe();
    }
    roomSelect.onchange=changeRoom;roomSelect.value=rooms.data[0].id;await changeRoom();
    form.onsubmit=async e=>{
      e.preventDefault();if(!activeRoom)return;
      const textValue=composer.value.trim();const selected=voiceBlob?new File([voiceBlob],"voice-note-"+Date.now()+".webm",{type:voiceBlob.type}):(attach.files?.[0]||null);
      if(!textValue&&!selected){status.textContent="Write a message or attach a file first.";return;}
      if(selected){
        if(selected.size>50*1024*1024){status.textContent="Attachment must be 50 MB or smaller.";return;}
        const allowed=/^(image\/(jpeg|png|webp|gif)|audio\/(webm|ogg|mpeg|mp4|wav)|application\/pdf|application\/vnd\.openxmlformats-officedocument\.(wordprocessingml\.document|presentationml\.presentation|spreadsheetml\.sheet))$/i;
        if(!allowed.test(selected.type)){status.textContent="This file type is not supported. Use an image, voice note, PDF, Word, PowerPoint or Excel document.";return;}
      }
      send.disabled=true;record.disabled=true;status.textContent="Sending…";
      try{
        let attachment_path=null;
        if(selected){
          const ext=(selected.name.split(".").pop()||"bin").replace(/[^a-z0-9]/gi,"").slice(0,8)||"bin";
          attachment_path=user.id+"/"+activeRoom.id+"/"+Date.now()+"-"+crypto.randomUUID()+"."+ext;
          const up=await supabaseClient.storage.from("rseen-chat-attachments").upload(attachment_path,selected,{contentType:selected.type,upsert:false});
          if(up.error)throw up.error;
        }
        const saved=await supabaseClient.from("rseen_chat_messages").insert({room_id:activeRoom.id,sender_id:user.id,sender_role:role,message_text:textValue||null,attachment_path,attachment_type:selected?.type||null,attachment_name:selected?.name||null}).select("id").single();
        if(saved.error)throw saved.error;
        composer.value="";attach.value="";voiceBlob=null;mediaHint.textContent="Attach an image, voice note or learning document (maximum 50 MB).";status.textContent="Message sent.";await loadMessages();
      }catch(err){status.textContent="Message could not be sent: "+(err.message||"Please try again.");status.style.color="#b42318";}
      finally{send.disabled=false;record.disabled=false;}
    };
  }

  async function selectPanel(panel) {
    if (currentPortal === PORTALS.student && panel && STUDENT_HIDDEN_PANEL_IDS.has(panel.id)) {
      renderMessage("This section is no longer part of the simplified student dashboard. Your existing academic records have been preserved.");
      return;
    }
    activeStudentPanel = currentPortal === PORTALS.student ? panel : null;
    const contentHeader = panelTitle?.closest(".content-header");
    if (contentHeader) contentHeader.hidden = currentPortal === PORTALS.admin && panel.id === "overview";
    if (panelTitle) panelTitle.textContent = currentPortal === PORTALS.admin && panel.id === "overview" ? "" : panel.title;
    const panelBreadcrumb = document.getElementById("panel-breadcrumb");
    if (panelBreadcrumb) panelBreadcrumb.textContent = panel.title || "Workspace";
    if (!panelContent) return;
    const portalKey = currentPortal === PORTALS.admin ? "admin" : "student";
    panelContent.dataset.portal = portalKey;
    panelContent.dataset.panelId = panel.id;
    panelContent.innerHTML = "";
    const auth = await supabaseClient.auth.getSession();
    const session = auth.data && auth.data.session;
    let adminAccessVerified = false;
    if (portalKey === "student" && session?.user && !["profile","logout"].includes(panel.id)) {
      const uid=session.user.id;
      const staffCheck=await supabaseClient.from("rseen_chat_staff").select("staff_role").eq("user_id",uid).maybeSingle();
      if(staffCheck.error){renderMessage("RSEEN could not verify your account access. Please refresh and try again.");return;}
      const isVerifiedStaff=!!staffCheck.data;
      if(isVerifiedStaff){
        renderMessage("Verified staff accounts do not have access to the student dashboard. Please contact the RSEEN administrator for staff access.");
        return;
      }
      if(!isVerifiedStaff){
        const [p,sp]=await Promise.all([
          supabaseClient.from("profiles").select("full_name,phone").eq("id",uid).maybeSingle(),
          supabaseClient.from("student_profiles").select("student_code,class_level,department,school_name").eq("user_id",uid).maybeSingle()
        ]);
        if(p.error||sp.error){renderMessage("RSEEN could not verify your student profile right now. Please refresh and try again.");return;}
        const pr=p.data||{},st=sp.data||{},missing=[];
        if(!pr.full_name)missing.push("full name");
        if(!st.student_code)missing.push("student code");
        if(!st.class_level)missing.push("class level");
        const departmentRequired=["subject-selection","my-subjects","assignments","tests","examinations","learning-centre","external-exam-preparation"].includes(panel.id);
        if(departmentRequired&&st.class_level?.startsWith("SSS")&&!st.department)missing.push("SSS department");
        if(missing.length){
          panelContent.innerHTML="";
          const card=document.createElement("section");card.className="admin-record-card";
          const h=document.createElement("h3");h.textContent="Complete your student profile";
          const note=document.createElement("p");note.textContent="Please add the following details to your student profile: "+missing.join(", ")+". Bank payout details and a profile picture are optional and can be added later.";
          const go=document.createElement("button");go.type="button";go.className="btn btn-primary";go.textContent="Complete My Profile";go.onclick=()=>selectPanel(PORTALS.student.panels.find(x=>x.id==="profile"));
          card.append(h,note,go);panelContent.append(card);return;
        }
      }
    }
    if (portalKey === "admin" && session?.user) {
      panelContent.textContent = "Checking administrator access…";
      const result = await supabaseClient.rpc("get_rseen_admin_overview");
      adminAccessVerified = !result.error;
      if (result.error) {
        renderMessage("Administrator access is not enabled for this signed-in account. The approved administrator account is required.");
      } else if (panel.id === "faq") {
        await renderRseenFAQPanel();
      } else if (panel.id === "complaints") {
        await renderAdminComplaintsPanel();
      } else if (panel.id === "profile") {
        await renderProfilePanel(true);
      } else if (panel.id === "overview") {
        const data = result.data || {};
        renderDashboardOverview("admin", data);
      } else if (panel.id === "announcements") {
        await renderCommunityPublisher("admin", "announcement");
      } else if (panel.id === "celebrations-promotions") {
        await renderCommunityPublisher("admin", null);
      } else if (panel.id === "subscription") {
        await renderAdminPaymentPanel();

      } else if (panel.id === "results") {
        await renderAdminResultsPanel();
      } else if (panel.id === "monthly-performance") {
        await renderAdminMonthlyPerformancePanel();
      } else if (panel.id === "assessment-rules") {
        renderMonthlyMarkingGuide("admin");
      } else if (panel.id === "academic-calendar") {
        await renderAcademicCalendar("admin");
      } else if (panel.id === "result-appeals") {
        await renderResultAppeals("admin");
      } else if (panel.id === "audit-centre") {
        await renderAuditCentre();
      } else if (panel.id === "leadership-ids") {
        await renderLeadershipIdentityPanel();
      } else if (panel.id === "leadership-management") {
        await renderLeadershipManagementPanel();
      } else if (panel.id === "add-leader") {
        await renderLeadershipAdmin("add");
      } else if (panel.id === "edit-leader") {
        await renderLeadershipAdmin("edit");
      } else if (panel.id === "elections-admin") {
        await renderElectionAdminPanel();
      } else if (panel.id === "question-bank") {
        await renderAssessmentControlCentre();
        await renderManualQuestionBankPanel();
      } else if (panel.id === "courses") {
        await renderAdminCoursesPanel();
        await renderAdminExternalExamPanel();
      } else if (panel.id === "complaints") {
        await renderAdminComplaintsPanel();
      } else if (panel.id === "faq") {
        await renderRseenFAQPanel();
      } else if (["assignments","tests","examinations","learning-centre"].includes(panel.id)) {
        const typeByPanel={assignments:"assignment",tests:"test",examinations:"examination","learning-centre":"course"};
        await renderAdminActivitiesPanel(panel.id==="assignments"?"all":typeByPanel[panel.id]);
      } else if (panel.id === "gift-awards") {
        await renderAdminGiftAwardsPanel();
      } else if (panel.id === "students") {
        await renderAdminStudents();
      } else if(panel.id==="certificates"){
        await renderAdminCertificatesPanel();
      } else if(panel.id==="founder-id"){
        await renderFounderIdPanel();
      } else if(panel.id==="admin-ids"){
        await renderAdminIdentityPanel();
      } else if(panel.id==="settings"){
        await renderAdminSystemSettings();
      } else {
        await renderAdminManager(panel);
      }
    } else if (portalKey === "student" && session?.user) {
      if (panel.id === "logout") {
        await recordSecurityEvent("logout");const signedOut=await supabaseClient.auth.signOut({scope:"local"});
        if(signedOut.error)renderMessage("Could not sign out safely: "+signedOut.error.message);
        else {currentPortal=null;userData=null;showScreen(homeScreen);if(sidebarNav)sidebarNav.innerHTML="";if(panelTitle)panelTitle.textContent="";}
      } else if (panel.id === "overview") {
        panelContent.textContent = "Loading your student dashboard…";
        const result = await supabaseClient.rpc("get_rseen_student_dashboard");
        if (result.error) renderMessage("Your dashboard could not load: "+result.error.message);
        else {
          const raw=result.data||{};
          const profile=raw.profile||{};
          const activeSession=raw.session||{};
          const data={
            ...raw,
            student_code:profile.student_code||"",
            class_level:profile.class_level||"",
            department:profile.department||"",
            session_title:activeSession.title||activeSession.session_code||"No active session",
            payment_status:raw.payment_confirmed===true?"confirmed":"Not paid",
            selected_subject_count:Number(raw.selected_subject_count||0)
          };
          renderDashboardOverview("student", data);
        }
      } else if (panel.id === "assessment-rules") renderMonthlyMarkingGuide("student");
      else if (panel.id === "academic-calendar") await renderAcademicCalendar("student");
      else if (panel.id === "result-appeals") await renderResultAppeals("student");
      else if (panel.id === "results") await renderStudentResultsPanel();
      else if (panel.id === "general-results") await renderGeneralClassResultsPanel();
      else if (panel.id === "profile") await renderProfilePanel(false);
      else if (panel.id === "subject-selection") await renderSubjectSelectionPanel();
      else if (panel.id === "my-subjects") await renderMySubjectsPanel();
      else if (panel.id === "subscription") await renderStudentPaymentPanel();
      else if (panel.id === "certificates") {if(await getPlatformSetting("certificates_enabled",true)===false)renderMessage("The certificate service is temporarily paused.");else await renderStudentCertificatesPanel();}
      else if (panel.id === "help") await renderStudentSupportPanel();
      else if (panel.id === "faq") await renderRseenFAQPanel();
      else if (panel.id === "settings") await renderStudentSettingsPanel();
      else if (panel.id === "announcements") await renderCommunityPublisher("student", "announcement");
      else if (panel.id === "celebrations-promotions") await renderCommunityPublisher("student", null);
      else if (panel.id === "rewards") await renderStudentRewardsPanel();
      else if (panel.id === "achievements") await renderStudentAchievementsPanel();
      else if (panel.id === "monthly-progress") await renderStudentMonthlyProgressPanel();
      else if (panel.id === "student-leadership") await renderStudentLeadershipPanel();
      else if (panel.id === "excos") await renderStudentExcosPanel();
      else if (panel.id === "leadership-workspace") await renderLeaderWorkspacePanel();
      else if (["assignments","tests","examinations"].includes(panel.id)) await renderStudentAiContentPanel(panel.id);
      else await renderDataPanel(panel);
    } else {
      renderAuthPanel(portalKey);
    }
    if (portalKey === "admin" && adminAccessVerified) decorateAdminPanel(panel);
    if (portalKey === "admin" && ["results","sessions"].includes(panel.id)) renderMonthlyMarkingGuide("admin");
    if (portalKey === "student" && panel.id === "results") renderMonthlyMarkingGuide("student");
    if (portalKey === "student" && panel.id !== "logout" && session?.user && panelContent && panelContent.childElementCount) {
      try {
        const leaderStatus=await supabaseClient.from("leadership_profiles").select("position_title,appointed_on").eq("student_user_id",session.user.id).eq("profile_category","excos").eq("is_published",true).order("appointed_on",{ascending:false}).limit(1).maybeSingle();
        if(leaderStatus.data && !panelContent.querySelector(".rseen-dashboard-leader-banner")){
          const banner=document.createElement("section");banner.className="rseen-dashboard-leader-banner";
          const title=document.createElement("strong");title.textContent="★ RSEEN STUDENT LEADER";
          const post=document.createElement("span");post.textContent=leaderStatus.data.position_title||"EXCOS";
          const note=document.createElement("small");note.textContent="Official student executive appointment";
          banner.append(title,post,note);panelContent.insertBefore(banner,panelContent.firstChild);
        }
      } catch(error) { console.warn("Student leadership badge could not be loaded:",error); }
      const toolsBar = document.createElement("div");
      toolsBar.className = "rseen-student-panel-tools";
      toolsBar.setAttribute("aria-label", "Student panel tools");
      const toolsInfo = document.createElement("span");
      toolsInfo.textContent = "Your information is securely loaded from RSEEN.";
      const toolsActions = document.createElement("div");
      toolsActions.className = "rseen-student-panel-actions";
      const refreshPanel = document.createElement("button");
      refreshPanel.type = "button";
      refreshPanel.className = "btn btn-secondary";
      refreshPanel.textContent = "↻ Refresh";
      refreshPanel.addEventListener("click", async () => {
        refreshPanel.disabled = true;
        refreshPanel.textContent = "Refreshing…";
        try { await selectPanel(panel); }
        finally { refreshPanel.disabled = false; }
      });
      const printPanel = document.createElement("button");
      printPanel.type = "button";
      printPanel.className = "btn btn-secondary";
      printPanel.textContent = "Print / Save";
      printPanel.addEventListener("click", () => window.print());
      toolsActions.append(refreshPanel);
      if (["profile","certificates"].includes(panel.id)) toolsActions.append(printPanel);
      toolsBar.append(toolsInfo, toolsActions);
      panelContent.appendChild(toolsBar);
    }
    addPanelGuidance(panel);
    if (sidebarNav) {
      Array.from(sidebarNav.children).forEach(btn => {
        btn.classList.toggle('is-active', btn.textContent === panel.label);
      });
    }
  }

  async function createRseenIdLoginPreferenceCard(userId, accountLabel) {
    const card=document.createElement("section");
    card.className="admin-record-card rseen-id-login-preference";
    const heading=document.createElement("h3");heading.textContent="Use ID to Login";
    const description=document.createElement("p");
    description.textContent="Choose whether your RSEEN ID card can be used as a passwordless sign-in method for your "+accountLabel+" account.";
    const row=document.createElement("label");row.className="rseen-setting-control";
    const copy=document.createElement("span");copy.className="rseen-setting-copy";
    const strong=document.createElement("strong");strong.textContent="Use ID to Login";
    const small=document.createElement("small");small.textContent="When enabled, anyone holding a clear copy of your ID QR code may be able to sign in. Keep it private and switch this OFF immediately if the card is lost or shared.";
    copy.append(strong,small);
    const toggle=document.createElement("span");toggle.className="rseen-setting-toggle";
    const state=document.createElement("span");state.className="rseen-setting-state";
    const input=document.createElement("input");input.type="checkbox";input.disabled=true;input.setAttribute("aria-label","Use ID to Login");
    const track=document.createElement("span");track.className="rseen-switch";track.setAttribute("aria-hidden","true");
    toggle.append(state,input,track);row.append(copy,toggle);
    const status=document.createElement("p");status.className="rseen-settings-status";status.setAttribute("role","status");status.textContent="Loading your preference…";
    card.append(heading,description,row,status);
    const result=await supabaseClient.from("rseen_id_login_preferences").select("enabled").eq("user_id",userId).maybeSingle();
    if(result.error){status.textContent="Could not load this setting: "+result.error.message;return card;}
    input.checked=result.data?.enabled===true;input.disabled=false;
    const update=()=>{state.textContent=input.checked?"Enabled":"Disabled";state.classList.toggle("is-on",input.checked);};
    update();status.textContent=input.checked?"ID login preference is enabled.":"ID login preference is disabled.";
    input.addEventListener("change",async()=>{
      const next=input.checked;if(next&&!window.confirm("Enable ID login? Anyone with a clear copy of your ID QR code may be able to access your account. Only continue if you accept this risk and will keep the QR private.")){input.checked=false;update();return;}input.disabled=true;status.textContent="Saving your preference…";
      const saved=await supabaseClient.from("rseen_id_login_preferences").upsert({user_id:userId,enabled:next,updated_at:new Date().toISOString()},{onConflict:"user_id"});
      input.disabled=false;
      if(saved.error){input.checked=!next;update();status.textContent="Could not save this setting: "+saved.error.message;return;}
      update();status.textContent=next?"Saved. Your ID login preference is ON.":"Saved. Your ID login preference is OFF.";
    });
    return card;
  }

  async function renderStudentSettingsPanel() {
    panelContent.innerHTML = "";
    const { data: { session }, error: sessionError } = await supabaseClient.auth.getSession();
    if (sessionError || !session?.user) {
      renderMessage("Please sign in to manage your account security.");
      return;
    }
    const user = session.user;
    const intro = document.createElement("p");
    intro.textContent = "Manage your RSEEN account security and personal details. Your student dashboard remains available while optional profile and payout details are completed.";

    // Account security is shown inside the existing Settings panel; no new dashboard panel is created.
    const account = document.createElement("section");
    account.className = "admin-record-card";
    const accountHeading = document.createElement("h3");
    accountHeading.textContent = "Account security overview";
    const accountNote = document.createElement("p");
    accountNote.textContent = "Review the identity currently signed in to this device and check your account verification status.";
    const accountGrid = document.createElement("div");
    accountGrid.className = "rseen-account-security-grid";
    const addAccountFact = (labelText, valueText, state) => {
      const item = document.createElement("div");
      item.className = "rseen-account-security-fact";
      const label = document.createElement("span");
      label.textContent = labelText;
      const value = document.createElement("strong");
      value.textContent = valueText;
      if (state) value.dataset.state = state;
      item.append(label, value);
      accountGrid.append(item);
    };
    addAccountFact("Signed-in email", user.email || "Email unavailable");
    addAccountFact("Email verification", user.email_confirmed_at ? "Verified" : "Not verified", user.email_confirmed_at ? "good" : "warning");
    const lastSignIn = user.last_sign_in_at ? new Date(user.last_sign_in_at) : null;
    addAccountFact("Most recent sign-in", lastSignIn && !Number.isNaN(lastSignIn.getTime()) ? lastSignIn.toLocaleString() : "Not available");
    const securityTip = document.createElement("p");
    securityTip.className = "rseen-account-security-tip";
    securityTip.textContent = "Keep your login details private. If you use a shared phone, sign out when you finish.";
    account.append(accountHeading, accountNote, accountGrid, securityTip);

    const security = document.createElement("section");
    security.className = "admin-record-card";
    const heading = document.createElement("h3");
    heading.textContent = "Change account password";
    const note = document.createElement("p");
    note.textContent = "Choose a strong password with at least 8 characters. Do not share your password with anyone.";
    const form = document.createElement("form");
    form.className = "auth-form";
    const makeField = (labelText, name, autocomplete) => {
      const wrap = document.createElement("div");
      wrap.className = "form-field";
      const label = document.createElement("label");
      label.textContent = labelText;
      const input = document.createElement("input");
      input.type = "password";
      input.name = name;
      input.autocomplete = autocomplete;
      input.required = true;
      input.minLength = 8;
      input.placeholder = "At least 8 characters";
      wrap.append(label, input);
      form.append(wrap);
      return input;
    };
    const password = makeField("New password", "new_password", "new-password");
    const confirm = makeField("Confirm new password", "confirm_password", "new-password");
    const submit = document.createElement("button");
    submit.type = "submit";
    submit.className = "btn btn-primary";
    submit.textContent = "Update password";
    const status = document.createElement("p");
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");
    form.append(submit, status);
    form.addEventListener("submit", async event => {
      event.preventDefault();
      status.textContent = "";
      if (password.value.length < 8) {
        status.textContent = "Your password must contain at least 8 characters.";
        return;
      }
      if (password.value !== confirm.value) {
        status.textContent = "The passwords do not match.";
        return;
      }
      submit.disabled = true;
      submit.textContent = "Updating…";
      try {
        const result = await supabaseClient.auth.updateUser({ password: password.value });
        if (result.error) throw result.error;
        await recordSecurityEvent("password_changed");
        form.reset();
        status.textContent = "Your password has been updated successfully.";
      } catch (error) {
        status.textContent = "Password update failed: " + (error.message || "Please sign in again and retry.");
      } finally {
        submit.disabled = false;
        submit.textContent = "Update password";
      }
    });
    security.append(heading, note, form);

    const quick = document.createElement("section");
    quick.className = "admin-record-card";
    const quickHeading = document.createElement("h3");
    quickHeading.textContent = "Profile and sign-in";
    const quickCopy = document.createElement("p");
    quickCopy.textContent = "Update your name, phone number, school and profile picture from My Profile. Sign out when using a shared device.";
    const actions = document.createElement("div");
    actions.className = "rseen-account-security-actions";
    const profileButton = document.createElement("button");
    profileButton.type = "button";
    profileButton.className = "btn btn-secondary";
    profileButton.textContent = "Open My Profile";
    profileButton.addEventListener("click", () => selectPanel(PORTALS.student.panels.find(panel => panel.id === "profile")));
    const logoutButton = document.createElement("button");
    logoutButton.type = "button";
    logoutButton.className = "btn btn-secondary";
    logoutButton.textContent = "Sign out on this device";
    logoutButton.addEventListener("click", () => selectPanel(PORTALS.student.panels.find(panel => panel.id === "logout")));
    const allDevicesButton = document.createElement("button");
    allDevicesButton.type = "button";
    allDevicesButton.className = "btn btn-secondary";
    allDevicesButton.textContent = "Sign out on all devices";
    allDevicesButton.addEventListener("click", async () => {
      if (!window.confirm("Sign out of RSEEN on every device? You will need to sign in again.")) return;
      allDevicesButton.disabled = true;
      allDevicesButton.textContent = "Signing out…";
      try {
        await recordSecurityEvent("global_logout");
        const result = await supabaseClient.auth.signOut({ scope: "global" });
        if (result.error) throw result.error;
        currentPortal = null;
        userData = null;
        activeStudentPanel = null;
        activeAssessmentInProgress = false;
        if (sidebarNav) sidebarNav.innerHTML = "";
        if (panelContent) panelContent.innerHTML = "";
        if (panelTitle) panelTitle.textContent = "";
        if (userEmail) userEmail.textContent = "";
        showScreen(homeScreen);
        window.history.replaceState({}, document.title, window.location.pathname);
      } catch (error) {
        allDevicesButton.disabled = false;
        allDevicesButton.textContent = "Sign out on all devices";
        window.alert("Could not sign out on all devices: " + (error.message || "Please try again."));
      }
    });
    actions.append(profileButton, logoutButton, allDevicesButton);
    quick.append(quickHeading, quickCopy, actions);
    const idLoginCard = await createRseenIdLoginPreferenceCard(user.id, "student / leadership");
    panelContent.append(intro, account, security, idLoginCard, quick);
  }

  async function renderProfilePanel(isAdmin = false) {
    panelContent.innerHTML = "";
    const { data: { session }, error: sessionError } = await supabaseClient.auth.getSession();
    if (sessionError || !session?.user) {
      panelContent.textContent = "Please sign in with your secure account to manage your profile.";
      return;
    }

    const user = session.user;
    panelContent.textContent = "Loading your profile…";
    try {
      const [profileResult, studentResult, bankResult] = await Promise.all([
        supabaseClient.from("profiles").select("full_name,phone,avatar_url").eq("id", user.id).maybeSingle(),
        isAdmin ? Promise.resolve({ data: null, error: null }) : supabaseClient.from("student_profiles").select("student_code,class_level,department,school_name,admission_year,nationality,country_of_study,identity_verification_token").eq("user_id", user.id).maybeSingle(),
        isAdmin ? Promise.resolve({ data: null, error: null }) : supabaseClient.from("student_bank_details").select("bank_name,account_name,account_number").eq("student_id", user.id).maybeSingle()
      ]);
      if (profileResult.error) throw profileResult.error;
      if (studentResult.error) throw studentResult.error;
      if (bankResult.error) throw bankResult.error;
      const profile = profileResult.data || {};
      const student = studentResult.data || {};
      const bank = bankResult.data || {};
      const safe = value => String(value ?? "").replace(/[&<>"']/g, char => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
      const avatarUrl = profile.avatar_url || "";
      const title = isAdmin ? "Administrator Profile" : "Student Profile";
      panelContent.innerHTML = `
        <section class="profile-photo-card">
          <h3>${title} Picture</h3>
          <div class="profile-photo-preview">
            ${avatarUrl
              ? '<img id="profile-avatar-preview" class="profile-avatar" src="' + safe(avatarUrl) + '" alt="Your profile picture">'
              : '<div id="profile-avatar-placeholder" class="profile-avatar-placeholder" aria-label="No profile picture">Add Photo</div>'}
          </div>
          <div class="profile-photo-actions">
            <label class="btn btn-primary" for="profile-photo-input">${avatarUrl ? "Change Profile Picture" : "Add Profile Picture"}</label>
            <input id="profile-photo-input" type="file" accept="image/jpeg,image/png,image/webp" hidden>
            ${avatarUrl ? '<button id="profile-photo-view" class="btn btn-secondary" type="button">View Picture</button><button id="profile-photo-download" class="btn btn-secondary" type="button">Download Picture</button>' : ""}
          </div>
          <p class="profile-photo-help">Choose a JPG, PNG or WEBP image up to 3 MB. Your picture is saved to your RSEEN account and can be replaced anytime.</p>
          <p id="profile-photo-status" role="status" aria-live="polite" hidden></p>
        </section>
        <div class="profile-summary">
          ${isAdmin ? '<p><strong>Account:</strong> ' + safe(user.email || "Signed in") + '</p>' : '<p><strong>Student code:</strong> ' + safe(student.student_code || "Not assigned yet") + '</p><p><strong>Account:</strong> ' + safe(user.email || "Signed in") + '</p>'}
        </div>
        <form id="profile-form" class="auth-form">
          <div class="form-field"><label for="p-fullname">Full Name</label><input id="p-fullname" name="full_name" value="${safe(profile.full_name || user.user_metadata?.full_name || "")}" required maxlength="120"></div>
          <div class="form-field"><label for="p-phone">Phone Number</label><input id="p-phone" name="phone" type="tel" value="${safe(profile.phone || "")}" maxlength="30" required></div>
          ${isAdmin ? "" : '<div class="form-field"><label for="p-nationality">Nationality</label><select id="p-nationality" name="nationality" required><option value="">Select your African nationality</option>'+window.RSEEN_AFRICAN_NATIONALITY_OPTIONS+'</select></div><div class="form-field"><label for="p-country-study">Country where you study</label><select id="p-country-study" name="country_of_study" required><option value="">Select your country of study</option>'+window.RSEEN_AFRICAN_NATIONALITY_OPTIONS+'</select></div><div class="form-field"><label>Class Level (protected)</label><input value="' + safe(student.class_level || "Not assigned") + '" readonly></div><div class="form-field"><label>Department (protected)</label><input value="' + safe(student.department || "Not applicable") + '" readonly></div><div class="form-field"><label for="p-school">School Name</label><input id="p-school" name="school_name" value="' + safe(student.school_name || "") + '" maxlength="160" required></div>'}
          <button type="submit" class="btn btn-primary">Save Profile Details</button>
          <p id="profile-status" role="status" aria-live="polite" hidden></p>
        </form>`;

      if (!isAdmin) {
        const nationalityField=document.getElementById("p-nationality");
        if(nationalityField) nationalityField.value=student.nationality||"";
        const countryStudyField=document.getElementById("p-country-study");
        if(countryStudyField) countryStudyField.value=student.country_of_study||student.nationality||"";
        const bankSection=document.createElement("section");bankSection.className="admin-record-card";
        const bankHeading=document.createElement("h3");bankHeading.textContent="Bank / payout account details";
        const bankNote=document.createElement("p");bankNote.textContent="Enter the account where RSEEN should send approved rewards or prizes. Your details are visible to authorised RSEEN administrators only.";
        const bankForm=document.createElement("form");bankForm.className="auth-form";bankForm.id="student-bank-details-form";
        bankForm.innerHTML='<div class="form-field"><label for="student-bank-name">Bank name</label><input id="student-bank-name" name="bank_name" maxlength="100" required></div><div class="form-field"><label for="student-bank-account-name">Account name</label><input id="student-bank-account-name" name="account_name" maxlength="120" required></div><div class="form-field"><label for="student-bank-account-number">Account number</label><input id="student-bank-account-number" name="account_number" inputmode="numeric" autocomplete="off" maxlength="10" pattern="[0-9]{10}" required></div><button type="submit" class="btn btn-primary">Save Bank Details</button><p id="student-bank-status" role="status" aria-live="polite"></p>';
        bankForm.querySelector('[name="bank_name"]').value=bank.bank_name||"";
        bankForm.querySelector('[name="account_name"]').value=bank.account_name||"";
        bankForm.querySelector('[name="account_number"]').value=bank.account_number||"";
        bankSection.append(bankHeading,bankNote,bankForm);if((student.country_of_study||student.nationality)==="Nigeria"){panelContent.append(bankSection);}else{const payoutNotice=document.createElement("section");payoutNotice.className="admin-record-card";const payoutTitle=document.createElement("h3");payoutTitle.textContent="Local reward payout setup";const payoutCopy=document.createElement("p");payoutCopy.textContent="Reward payout details for "+(student.country_of_study||student.nationality)+" will be collected when a supported local payment method is available. Nigerian bank account details are not requested for students in other countries.";payoutNotice.append(payoutTitle,payoutCopy);panelContent.append(payoutNotice);}
        bankForm.onsubmit=async event=>{event.preventDefault();const values=Object.fromEntries(new FormData(bankForm).entries());const saveButton=bankForm.querySelector('button[type="submit"]');const feedback=bankForm.querySelector('[role="status"]');const accountNumber=values.account_number.trim();if(!/^\d{10}$/.test(accountNumber)){feedback.textContent="Enter a valid 10-digit Nigerian bank account number.";return;}saveButton.disabled=true;feedback.textContent="Saving your payout details…";try{const saved=await supabaseClient.from("student_bank_details").upsert({student_id:user.id,bank_name:values.bank_name.trim(),account_name:values.account_name.trim(),account_number:accountNumber,updated_at:new Date().toISOString()},{onConflict:"student_id"});if(saved.error)throw saved.error;feedback.textContent="Your bank details have been saved securely.";feedback.style.color="green";}catch(error){feedback.textContent="Could not save bank details: "+(error.message||"Please retry.");feedback.style.color="#b42318";}finally{saveButton.disabled=false;}};
        const identity = document.createElement("section");
        identity.className = "student-identity-centre";
        const identityHeading = document.createElement("div");
        identityHeading.className = "student-identity-heading";
        const headingCopy = document.createElement("div");
        const kicker = document.createElement("span");
        kicker.className = "overview-section-kicker";
        kicker.textContent = "OFFICIAL STUDENT IDENTITY";
        const identityTitle = document.createElement("h3");
        identityTitle.textContent = "My RSEEN Student ID";
        const identityNote = document.createElement("p");
        identityNote.textContent = "Download your official RSEEN ID card as an image. Your latest approved monthly score and grade appear on the card.";
        headingCopy.append(kicker,identityTitle,identityNote);
        identityHeading.appendChild(headingCopy);

        let activeSessionResult=await supabaseClient.from("monthly_sessions").select("id,title").eq("status","active").order("starts_on",{ascending:false}).limit(1).maybeSingle();
        if(!activeSessionResult.data)activeSessionResult=await supabaseClient.from("monthly_sessions").select("id,title").order("starts_on",{ascending:false}).limit(1).maybeSingle();
        const idSession=activeSessionResult.data;
        let idResult=null;
        if(idSession){
          const resultQuery=await supabaseClient.from("student_results").select("overall_percent,rating_band,position,level_position,finalized,finalized_at").eq("student_id",user.id).eq("session_id",idSession.id).eq("finalized",true).maybeSingle();
          if(resultQuery.error)throw resultQuery.error;
          idResult=resultQuery.data;
        }
        const leadershipQuery=await supabaseClient.from("leadership_profiles").select("position_title,appointed_on").eq("student_user_id",user.id).eq("profile_category","excos").eq("is_published",true).order("appointed_on",{ascending:false}).limit(1).maybeSingle();
        if(leadershipQuery.error)throw leadershipQuery.error;
        const idData={
          is_leader:!!leadershipQuery.data,leadership_position:leadershipQuery.data?.position_title||null,appointed_on:leadershipQuery.data?.appointed_on||null,identity_verification_token:student.identity_verification_token||null,
          full_name:profile.full_name||user.user_metadata?.full_name||"RSEEN Student",
          avatar_url:avatarUrl,student_code:student.student_code,class_level:student.class_level,
          department:student.department,school_name:student.school_name,admission_year:student.admission_year,
          country_of_study:student.country_of_study||student.nationality,nationality:student.nationality,
          session_title:idSession?.title||"Current monthly session",
          result_finalized:Boolean(idResult),score_percent:idResult?.overall_percent,
          rating_band:idResult?.rating_band,position:idResult?.position,level_position:idResult?.level_position
        };
        const idCard = document.createElement("article");
        idCard.className = "rseen-student-id-card";
        idCard.style.cssText="width:100%;max-width:900px;margin:14px auto;padding:8px;background:#fff;border-radius:18px;box-shadow:0 8px 28px rgba(0,0,0,.12)";
        const idPreview=document.createElement("img");idPreview.alt="Your RSEEN category student ID card";
        idPreview.style.cssText="display:block;width:100%;height:auto;border-radius:12px";
        idPreview.src="/assets/rseen-logo.svg";
        buildRseenDownloadBlob("student_id",{...idData,country_of_study:student.country_of_study||student.nationality,nationality:student.nationality})
          .then(blob=>{const previewUrl=URL.createObjectURL(blob);idPreview.src=previewUrl;idPreview.onload=()=>URL.revokeObjectURL(previewUrl);})
          .catch(error=>console.warn("Student ID preview could not be rendered:",error));
        idCard.append(idPreview);
        const actions=document.createElement("div");actions.className="student-id-actions";
        const download=document.createElement("button");download.type="button";download.className="btn btn-primary";download.textContent="Download Student ID Card";download.disabled=!student.student_code;
        const downloadStatus=document.createElement("p");downloadStatus.setAttribute("role","status");downloadStatus.setAttribute("aria-live","polite");
        download.addEventListener("click",async()=>{
          download.disabled=true;download.textContent="Generating ID card…";downloadStatus.textContent="Preparing your official RSEEN student ID card…";
          try{
            const generated=await supabaseClient.rpc("generate_rseen_student_document",{p_document_type:"student_id"});
            if(generated.error)throw generated.error;
            const payload=Array.isArray(generated.data)?generated.data[0]:generated.data;
            if(!payload||payload.document_type!=="student_id"||!payload.verification_code)throw new Error("RSEEN did not return a complete student ID record. Please refresh and try again.");
            const cardData={...payload,identity_verification_token:payload.identity_verification_token||idData.identity_verification_token,full_name:idData.full_name,avatar_url:idData.avatar_url,student_code:idData.student_code,class_level:idData.class_level,department:idData.department,school_name:idData.school_name,admission_year:idData.admission_year,country_of_study:student.country_of_study||student.nationality,nationality:student.nationality,session_title:idSession?.title||payload.session_title,score_percent:idResult?.overall_percent,rating_band:idResult?.rating_band||payload.rating_band,result_finalized:Boolean(idResult),is_leader:idData.is_leader,leadership_position:idData.leadership_position,appointed_on:idData.appointed_on};
            await downloadRseenDocument("student_id",cardData,download,downloadStatus);
          }catch(error){downloadStatus.textContent=error.message||"Student ID generation failed. Please try again.";download.disabled=false;download.textContent="Download Student ID Card";}
        });
        const copy=document.createElement("button");copy.type="button";copy.className="btn btn-secondary";copy.textContent="Copy Student Code";
        copy.disabled=!student.student_code;
        copy.addEventListener("click",async()=>{try{await navigator.clipboard.writeText(student.student_code);copy.textContent="Copied!";setTimeout(()=>copy.textContent="Copy Student Code",1800);}catch(_){window.prompt("Copy your student code:",student.student_code);}});
        actions.append(download,copy);

        // Personal student QR: opens the student portal; authentication remains mandatory.
        const studentQrSection=document.createElement("section");
        studentQrSection.className="admin-record-card rseen-student-qr";
        const studentQrTitle=document.createElement("h3");studentQrTitle.textContent="My Student Dashboard QR Code";
        const studentQrNote=document.createElement("p");studentQrNote.textContent="Scan this code to open the RSEEN student portal. Sign in securely to access your dashboard.";
        const studentQrImage=document.createElement("img");
        const studentQrTarget=new URL("/",window.location.origin);
        studentQrTarget.searchParams.set("rseen_student",student.student_code||"student");
        studentQrImage.alt="Personal RSEEN student portal QR code";
        studentQrImage.width=220;studentQrImage.height=220;
        studentQrImage.loading="lazy";
        studentQrImage.style.cssText="display:block;width:220px;height:220px;max-width:100%;margin:12px auto;background:#fff;border:8px solid #fff;border-radius:12px;box-shadow:0 2px 12px rgba(0,0,0,.12)";
        studentQrImage.src="https://api.qrserver.com/v1/create-qr-code/?size=220x220&format=png&margin=10&data="+encodeURIComponent(studentQrTarget.toString());
        const studentQrLink=document.createElement("a");studentQrLink.href=studentQrTarget.toString();studentQrLink.target="_blank";studentQrLink.rel="noopener noreferrer";studentQrLink.textContent="Open my student portal link";
        studentQrLink.style.cssText="display:block;text-align:center;overflow-wrap:anywhere";
        const studentQrDownload=document.createElement("button");studentQrDownload.type="button";studentQrDownload.className="btn btn-secondary";studentQrDownload.textContent="Download My QR Code";
        const studentQrStatus=document.createElement("p");studentQrStatus.setAttribute("role","status");studentQrStatus.setAttribute("aria-live","polite");
        studentQrDownload.disabled=!student.student_code;
        studentQrDownload.addEventListener("click",async()=>{
          studentQrDownload.disabled=true;studentQrStatus.textContent="Preparing your QR code…";
          try{const response=await fetch(studentQrImage.src);if(!response.ok)throw new Error("QR image service unavailable");const blob=await response.blob();const objectUrl=URL.createObjectURL(blob);const link=document.createElement("a");link.href=objectUrl;link.download="RSEEN-"+student.student_code+"-Dashboard-QR.png";document.body.appendChild(link);link.click();link.remove();URL.revokeObjectURL(objectUrl);studentQrStatus.textContent="Your QR code has been downloaded.";}
          catch(error){studentQrStatus.textContent="Could not download automatically. Open the QR image and save it from your browser.";}
          finally{studentQrDownload.disabled=false;}
        });
        studentQrSection.append(studentQrTitle,studentQrNote,studentQrImage,studentQrLink,studentQrDownload,studentQrStatus);


        const completeness=document.createElement("div");completeness.className="student-profile-completeness";
        const required=[Boolean(profile.full_name),Boolean(user.email),Boolean(student.student_code),Boolean(student.class_level),Boolean(profile.phone),Boolean(student.school_name),Boolean(student.nationality),Boolean(student.country_of_study),!student.class_level?.startsWith("SSS")||Boolean(student.department)];
        const percent=Math.round(required.filter(Boolean).length/required.length*100);
        const payoutComplete=Boolean(bank.bank_name&&bank.account_name&&bank.account_number);
        const completeTitle=document.createElement("strong");completeTitle.textContent="Profile completeness · "+percent+"%";
        const track=document.createElement("div");track.className="student-profile-progress";
        const fill=document.createElement("span");fill.style.width=percent+"%";track.appendChild(fill);
        const completeNote=document.createElement("p");completeNote.textContent=percent===100?"Your essential student profile is complete. "+(payoutComplete?"Your reward payout details are also saved.":"You can add bank payout details later if you become eligible for a cash reward."):"Add your name, phone number, African nationality, country of study, school and class details to complete your student identity. Profile photo and bank payout details are optional and do not lock your dashboard.";
        completeness.append(completeTitle,track,completeNote);
        identity.append(identityHeading,idCard,actions,downloadStatus,studentQrSection,completeness);
        try{
          const leaderIdentity=await supabaseClient.rpc("get_my_rseen_leadership_identity");
          if(leaderIdentity.error)throw leaderIdentity.error;
          if(leaderIdentity.data?.valid){
            const leaderSection=document.createElement("section");leaderSection.className="admin-record-card";
            const leaderHeading=document.createElement("h3");leaderHeading.textContent="My Official RSEEN Leadership ID";
            const leaderNote=document.createElement("p");leaderNote.textContent="Your leadership identity is linked to this account. Use this card to verify your official position.";
            const leaderImage=document.createElement("img");leaderImage.alt="Your official RSEEN Leadership ID";leaderImage.style.cssText="display:block;width:100%;max-width:850px;height:auto;margin:14px auto;border-radius:16px";
            const leaderData={...leaderIdentity.data,avatar_url:leaderIdentity.data.photo_url||avatarUrl};
            const leaderBlob=await buildRseenDownloadBlob("leader_id",leaderData);const leaderUrl=URL.createObjectURL(leaderBlob);leaderImage.src=leaderUrl;leaderImage.onload=()=>URL.revokeObjectURL(leaderUrl);
            const leaderDownload=document.createElement("button");leaderDownload.type="button";leaderDownload.className="btn btn-primary";leaderDownload.textContent="Download Leadership ID";
            leaderDownload.onclick=async()=>{leaderDownload.disabled=true;leaderDownload.textContent="Preparing download…";try{const blob=await buildRseenDownloadBlob("leader_id",leaderData);const url=URL.createObjectURL(blob);const link=document.createElement("a");link.href=url;link.download="RSEEN-Leadership-ID-"+String(student.student_code||"Leader").replace(/[^a-z0-9_-]/gi,"-")+".png";document.body.append(link);link.click();link.remove();window.setTimeout(()=>URL.revokeObjectURL(url),120000);leaderDownload.textContent="Download Leadership ID";}catch(error){leaderDownload.textContent="Download Leadership ID";alert(error.message||"Leadership ID download failed.");}finally{leaderDownload.disabled=false;}};
            const verifyLink=document.createElement("a");verifyLink.href=location.origin+"/verify.html?type=leader&token="+encodeURIComponent(leaderIdentity.data.verification_token);verifyLink.target="_blank";verifyLink.rel="noopener noreferrer";verifyLink.textContent="Open my public leadership verification page";
            leaderSection.append(leaderHeading,leaderNote,leaderImage,leaderDownload,verifyLink);identity.append(leaderSection);
          }
        }catch(error){console.warn("RSEEN leadership ID could not be loaded:",error);}
        panelContent.appendChild(identity);
      }

      const photoInput = document.getElementById("profile-photo-input");
      const photoStatus = document.getElementById("profile-photo-status");
      if (photoInput) photoInput.addEventListener("change", async () => {
        const file = photoInput.files?.[0];
        if (!file) return;
        if (!["image/jpeg","image/png","image/webp"].includes(file.type)) {
          photoStatus.textContent = "Please choose a JPG, PNG or WEBP image.";
          photoStatus.style.color = "#b42318"; photoStatus.hidden = false; photoInput.value = ""; return;
        }
        if (file.size > 3 * 1024 * 1024) {
          photoStatus.textContent = "The image is too large. Maximum size is 3 MB.";
          photoStatus.style.color = "#b42318"; photoStatus.hidden = false; photoInput.value = ""; return;
        }
        photoInput.disabled = true;
        photoStatus.textContent = "Uploading your picture…"; photoStatus.style.color = ""; photoStatus.hidden = false;
        try {
          const extension = file.type === "image/jpeg" ? "jpg" : file.type === "image/png" ? "png" : "webp";
          const objectPath = user.id + "/avatar." + extension;
          const upload = await supabaseClient.storage.from("profile-photos").upload(objectPath, file, {
            cacheControl: "3600", upsert: true, contentType: file.type
          });
          if (upload.error) throw upload.error;
          const publicResult = supabaseClient.storage.from("profile-photos").getPublicUrl(objectPath);
          const publicUrl = publicResult.data.publicUrl + "?v=" + Date.now();
          const update = await supabaseClient.from("profiles").update({ avatar_url: publicUrl }).eq("id", user.id);
          if (update.error) throw update.error;
          photoStatus.textContent = "Profile picture saved successfully.";
          photoStatus.style.color = "green";
          await renderProfilePanel(isAdmin);
        } catch (error) {
          console.error("RSEEN profile picture upload failed:", error);
          photoStatus.textContent = "Picture upload failed: " + (error.message || "Please try again.");
          photoStatus.style.color = "#b42318"; photoStatus.hidden = false;
          photoInput.disabled = false;
        }
      });

      const viewButton = document.getElementById("profile-photo-view");
      if (viewButton && avatarUrl) viewButton.onclick = () => window.open(avatarUrl, "_blank", "noopener,noreferrer");
      const downloadButton = document.getElementById("profile-photo-download");
      if (downloadButton && avatarUrl) downloadButton.onclick = async () => {
        downloadButton.disabled = true;
        try {
          const response = await fetch(avatarUrl);
          if (!response.ok) throw new Error("Could not retrieve the image.");
          const blob = await response.blob();
          const objectUrl = URL.createObjectURL(blob);
          const link = document.createElement("a");
          link.href = objectUrl; link.download = (isAdmin ? "rseen-admin" : "rseen-student") + "-profile-picture";
          document.body.appendChild(link); link.click(); link.remove();
          URL.revokeObjectURL(objectUrl);
        } catch (error) {
          photoStatus.textContent = "Download could not start. Use View Picture, then save the image from your browser.";
          photoStatus.style.color = "#b42318"; photoStatus.hidden = false;
        } finally { downloadButton.disabled = false; }
      };

      document.getElementById("profile-form").onsubmit = async event => {
        event.preventDefault();
        const form = event.currentTarget;
        const button = form.querySelector("button[type=submit]");
        const status = document.getElementById("profile-status");
        const values = Object.fromEntries(new FormData(form).entries());
        button.disabled = true; status.hidden = true;
        try {
          const { error: profileError } = await supabaseClient.from("profiles").update({
            full_name: values.full_name.trim(), phone: values.phone.trim() || null
          }).eq("id", user.id);
          if (profileError) throw profileError;
          if (!isAdmin) {
            const { error: studentError } = await supabaseClient.from("student_profiles").update({
              school_name: values.school_name.trim() || null,
              nationality: values.nationality.trim(),
              country_of_study: values.country_of_study.trim()
            }).eq("user_id", user.id);
            if (studentError) throw studentError;
          }
          status.textContent = "Your profile details have been saved.";
          status.style.color = "green"; status.hidden = false;
        } catch (error) {
          console.error("RSEEN profile save failed:", error);
          status.textContent = "We could not save your profile details. Please try again.";
          status.style.color = "#b42318"; status.hidden = false;
        } finally { button.disabled = false; }
      };
      if (isAdmin) await renderAdminProfileExtras(user, profile);
      else await renderStudentProfileSecurity(user);
    } catch (error) {
      console.error("RSEEN profile load failed:", error);
      panelContent.textContent = "We could not load your profile. Please refresh and try again. " + (error.message || "");
    }
  }


  async function renderStudentProfileSecurity(user){
    const section=document.createElement("section");section.className="admin-record-card";
    const heading=document.createElement("h3");heading.textContent="Login email & security";
    const note=document.createElement("p");note.textContent="Your verified Gmail is your RSEEN login identity. Set or change your private login code here. RSEEN stores the credential securely through Supabase Authentication and never displays it to administrators.";
    const emailForm=document.createElement("form");emailForm.className="auth-form";
    emailForm.innerHTML='<div class="form-field"><label for="leader-login-email">Login Gmail address</label><input id="leader-login-email" type="email" autocomplete="email" required></div><button type="submit" class="btn btn-secondary">Update login Gmail</button><p role="status" id="leader-email-status"></p>';
    emailForm.querySelector("#leader-login-email").value=user.email||"";
    emailForm.onsubmit=async e=>{e.preventDefault();const button=emailForm.querySelector("button"),status=emailForm.querySelector("[role=status]");button.disabled=true;status.textContent="Requesting email change…";try{const changed=await supabaseClient.auth.updateUser({email:emailForm.querySelector("input").value.trim().toLowerCase()});if(changed.error)throw changed.error;status.textContent="A confirmation link has been sent. Your login Gmail changes only after you confirm it."; }catch(error){status.textContent=error.message||"Email update failed.";}finally{button.disabled=false;}};
    const codeForm=document.createElement("form");codeForm.className="auth-form";
    codeForm.innerHTML='<div class="form-field"><label for="leader-new-code">New login code (minimum 8 characters)</label><input id="leader-new-code" type="password" minlength="8" autocomplete="new-password" required></div><div class="form-field"><label for="leader-confirm-code">Confirm new login code</label><input id="leader-confirm-code" type="password" minlength="8" autocomplete="new-password" required></div><button type="submit" class="btn btn-primary">Save my login code</button><p role="status" id="leader-code-status"></p>';
    codeForm.onsubmit=async e=>{e.preventDefault();const next=codeForm.querySelector("#leader-new-code").value,confirm=codeForm.querySelector("#leader-confirm-code").value,button=codeForm.querySelector("button"),status=codeForm.querySelector("[role=status]");if(next.length<8||next!==confirm){status.textContent=next!==confirm?"The login codes do not match.":"Use at least 8 characters.";return;}button.disabled=true;status.textContent="Saving your secure login code…";try{const changed=await supabaseClient.auth.updateUser({password:next});if(changed.error)throw changed.error;await recordSecurityEvent("password_changed");codeForm.reset();status.textContent="Your login code has been saved. Use it with your Gmail whenever you sign in."; }catch(error){status.textContent=error.message||"Login code could not be saved.";}finally{button.disabled=false;}};
    section.append(heading,note,emailForm,codeForm);panelContent.append(section);
  }

  async function renderAdminProfileExtras(user, profile) {
    const section=document.createElement("section");section.className="admin-profile-upgrade";
    const security=document.createElement("section");security.className="admin-profile-card";
    const heading=document.createElement("h3");heading.textContent="Account security";const note=document.createElement("p");note.textContent="Keep your administrator password private. Use a strong password and sign out when using a shared device.";
    const form=document.createElement("form");form.className="admin-profile-security-form";
    form.innerHTML='<label for="admin-current-password">Current password</label><input id="admin-current-password" type="password" autocomplete="current-password" required><label for="admin-new-password">New password</label><input id="admin-new-password" type="password" minlength="10" autocomplete="new-password" required><label for="admin-confirm-password">Confirm new password</label><input id="admin-confirm-password" type="password" minlength="10" autocomplete="new-password" required><button type="submit" class="btn btn-primary">Update password</button><p id="admin-password-status" role="status"></p>';
    const actions=document.createElement("div");actions.className="admin-action-row";const signout=document.createElement("button");signout.type="button";signout.className="btn btn-secondary";signout.textContent="Sign out all devices";const status=document.createElement("p");status.setAttribute("role","status");
    form.onsubmit=async e=>{e.preventDefault();const current=form.querySelector("#admin-current-password").value,next=form.querySelector("#admin-new-password").value,confirm=form.querySelector("#admin-confirm-password").value,feedback=form.querySelector("#admin-password-status"),button=form.querySelector("button[type=submit]");if(next.length<10||next!==confirm){feedback.textContent="Use at least 10 characters and make sure the new passwords match.";return;}button.disabled=true;feedback.textContent="Verifying current password…";try{const verify=await supabaseClient.auth.signInWithPassword({email:user.email,password:current});if(verify.error)throw new Error("Current password is incorrect.");const changed=await supabaseClient.auth.updateUser({password:next});if(changed.error)throw changed.error;await recordSecurityEvent("password_changed");form.reset();feedback.textContent="Password updated successfully.";}catch(error){feedback.textContent=error.message||"Password update failed.";}finally{button.disabled=false;}};
    signout.onclick=async()=>{if(!window.confirm("Sign out this administrator account from all devices?"))return;await recordSecurityEvent("logout");const result=await supabaseClient.auth.signOut({scope:"global"});if(result.error){status.textContent="Could not sign out: "+result.error.message;return;}window.location.reload();};
    actions.append(signout);security.append(heading,note,form,actions,status);section.append(security);panelContent.append(section);
  }

  

    function renderRecoveryForm() {
    currentPortal = null;
    userData = null;
    showScreen(dashboardShell);
    if (panelTitle) panelTitle.textContent = "Secure Account Recovery";
    if (panelContent) panelContent.innerHTML = "";
    const wrap = document.createElement("section");
    wrap.className = "auth-form";
    const heading = document.createElement("h3");
    heading.textContent = "Set a new login credential";
    const intro = document.createElement("p");
    intro.textContent = "Choose a new password or student login code with at least 8 characters. This will replace the old credential for this account.";
    const form = document.createElement("form");
    form.className = "auth-form";
    form.innerHTML = '<div class="form-field"><label for="rseen-new-credential">New password / login code</label><input id="rseen-new-credential" type="password" minlength="8" autocomplete="new-password" required></div><div class="form-field"><label for="rseen-confirm-credential">Confirm new password / login code</label><input id="rseen-confirm-credential" type="password" minlength="8" autocomplete="new-password" required></div><button class="btn btn-primary" type="submit">Save new credential</button>';
    const status = document.createElement("p");
    status.setAttribute("role","status");
    status.setAttribute("aria-live","polite");
    form.onsubmit = async event => {
      event.preventDefault();
      const first = form.querySelector("#rseen-new-credential");
      const second = form.querySelector("#rseen-confirm-credential");
      const button = form.querySelector('button[type="submit"]');
      if (first.value.length < 8) { status.textContent = "Your new credential must contain at least 8 characters."; status.style.color = "#b42318"; return; }
      if (first.value !== second.value) { status.textContent = "The two entries do not match. Please try again."; status.style.color = "#b42318"; return; }
      button.disabled = true;
      status.textContent = "Saving your new credential…";
      try {
        const { error } = await supabaseClient.auth.updateUser({ password: first.value });
        if (error) throw error;
        form.hidden = true;
        status.style.color = "green";
        status.textContent = "Your new credential has been saved. Return to the welcome page and sign in using it.";
        const back = document.createElement("button");
        back.type = "button";
        back.className = "btn btn-secondary";
        back.textContent = "Return to welcome page";
        back.onclick = async () => {
          await supabaseClient.auth.signOut();
          currentPortal = null;
          userData = null;
          showScreen(homeScreen);
          window.history.replaceState({}, document.title, window.location.pathname);
        };
        wrap.appendChild(back);
        first.value = "";
        second.value = "";
      } catch (error) {
        status.style.color = "#b42318";
        status.textContent = error.message || "The new credential could not be saved. Please request another recovery email.";
        button.disabled = false;
      }
    };
    wrap.append(heading,intro,form,status);
    panelContent.append(wrap);
  }

  function initPlatformExperience() {
    // A lightweight connection indicator keeps the existing dashboards usable
    // without introducing another panel or interrupting active assessment work.
    let notice = document.getElementById("rseen-connection-status");
    if (!notice) {
      notice = document.createElement("div");
      notice.id = "rseen-connection-status";
      notice.className = "rseen-connection-status";
      notice.setAttribute("role", "status");
      notice.setAttribute("aria-live", "polite");
      notice.hidden = true;
      notice.innerHTML = '<span class="rseen-connection-dot" aria-hidden="true"></span><span class="rseen-connection-message"></span><button type="button" class="rseen-connection-dismiss" aria-label="Dismiss connection notice">×</button>';
      document.body.prepend(notice);
      notice.querySelector(".rseen-connection-dismiss").addEventListener("click", () => { notice.hidden = true; });
    }
    const message = notice.querySelector(".rseen-connection-message");
    const updateConnection = () => {
      if (!navigator.onLine) {
        message.textContent = "You are offline. RSEEN will reconnect automatically when your internet returns.";
        notice.classList.add("is-offline");
        notice.hidden = false;
      } else if (notice.classList.contains("is-offline")) {
        message.textContent = "Connection restored. Refresh the current information if it does not update automatically.";
        notice.classList.remove("is-offline");
        notice.hidden = false;
        window.setTimeout(() => {
          if (navigator.onLine && !notice.classList.contains("is-offline")) notice.hidden = true;
        }, 6500);
      }
    };
    window.addEventListener("offline", updateConnection);
    window.addEventListener("online", updateConnection);
    updateConnection();

    // Keep keyboard users able to dismiss the mobile navigation.
    document.addEventListener("keydown", event => {
      if (event.key !== "Escape") return;
      const sidebar = document.getElementById("sidebar");
      const backdrop = document.getElementById("sidebar-backdrop");
      const panelsButton = document.getElementById("panels-btn");
      if (sidebar?.classList.contains("is-open")) {
        sidebar.classList.remove("is-open");
        if (backdrop) backdrop.hidden = true;
        panelsButton?.setAttribute("aria-expanded", "false");
        panelsButton?.focus();
      }
    });
  }

  async function init() {
    initPlatformExperience();
    initRseenDeviceNotifications();
    supabaseClient.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") {
        window.setTimeout(() => renderRecoveryForm(), 0);
      }
    });
    if (footerYear) footerYear.textContent = new Date().getFullYear(); 
// Register the offline-capable install service worker.
    if ("serviceWorker" in navigator && window.location.protocol === "https:") {
      window.addEventListener("load", () => navigator.serviceWorker.register("/service-worker.js").catch(err => console.warn("RSEEN offline support could not be enabled:", err)));
    }
    const installSection = document.querySelector(".welcome-install-section");
    const installButton = document.getElementById("install-app-btn");
    const installNotice = document.getElementById("install-notice");
    const installNoticeButton = document.getElementById("install-notice-btn");
    const installNoticeClose = document.getElementById("install-notice-close");
    const installHelp = document.getElementById("install-help");
    const isInstalledApp = () => Boolean(
      window.matchMedia?.("(display-mode: standalone)").matches ||
      window.navigator.standalone === true
    );
    const hideInstallUI = () => {
      if (installSection) installSection.hidden = true;
      if (installNotice) installNotice.hidden = true;
      if (installHelp) installHelp.hidden = true;
    };
    const runInstallPrompt = async () => {
      if (!deferredInstallPrompt) return;
      const promptEvent = deferredInstallPrompt;
      deferredInstallPrompt = null;
      try {
        await promptEvent.prompt();
        const choice = await promptEvent.userChoice;
        if (choice?.outcome === "accepted") hideInstallUI();
        else if (installNotice) installNotice.hidden = true;
      } catch (error) {
        console.warn("RSEEN installation prompt could not be opened:", error);
        if (installNotice) installNotice.hidden = true;
      }
    };
    // Only browsers that expose a real install prompt see this notification.
    // Installed copies and browsers without install support never see a false prompt.
    if (isInstalledApp()) hideInstallUI();
    window.addEventListener("beforeinstallprompt", event => {
      if (isInstalledApp()) return;
      event.preventDefault();
      deferredInstallPrompt = event;
      if (installSection) installSection.hidden = false;
      if (installNotice) installNotice.hidden = false;
      if (installHelp) installHelp.hidden = true;
    });
    installButton?.addEventListener("click", runInstallPrompt);
    installNoticeButton?.addEventListener("click", runInstallPrompt);
    installNoticeClose?.addEventListener("click", () => {
      if (installNotice) installNotice.hidden = true;
    });
    window.addEventListener("appinstalled", () => {
      deferredInstallPrompt = null;
      hideInstallUI();
    });

    // Temporary code-only demo access until backend implementation is complete.
    document.getElementById('student-portal-btn').onclick = () => openPortal('student');
    document.getElementById('welcome-dock-login')?.addEventListener('click', () => openPortal('student'));
    const openStudentLogin = async (registerMode = false) => {
      await openPortal('student');
      if (registerMode) {
        const registerAction = document.getElementById('rseen-register');
        if (registerAction) registerAction.click();
      }
    };
    document.getElementById('welcome-login-btn')?.addEventListener('click', () => openStudentLogin(false));
    document.getElementById('welcome-register-btn')?.addEventListener('click', () => openStudentLogin(true));
    document.querySelectorAll('[data-open-student]').forEach(button => button.addEventListener('click', () => openStudentLogin(false)));
    // QR links always open the student portal first. A signed-in student proceeds to
    // their dashboard; otherwise the normal secure student sign-in screen is shown.
    try {
      const routeParams=new URLSearchParams(window.location.search);
      const qrStudentCode=routeParams.get("rseen_student");
      const requestedPortal=routeParams.get("portal");
      if(qrStudentCode||requestedPortal==="student") window.setTimeout(()=>openPortal("student"),0);
    } catch(error) { console.warn("RSEEN student QR route could not be read:",error); }
    const welcomeYear = document.getElementById('welcome-year');
    if (welcomeYear) welcomeYear.textContent = "2027";
    // Keep the welcome hero on a normal, versioned static image URL.
    // The previous base64 fetch could fail on some hosting/CDN MIME configurations.
    const welcomeStudentImage = document.querySelector(".graduation-hero-image");
    if (welcomeStudentImage) {
      const primaryWelcomeImage = "/assets/file_000000005c4891f4be5e1d3ed83db0ab.png?v=rseen-welcome-hero-2027-v4";
      const fallbackWelcomeImage = "/assets/rseen-graduation-hero.svg?v=rseen-welcome-fallback-2027-v4";
      welcomeStudentImage.addEventListener("error", function useWelcomeFallback() {
        welcomeStudentImage.removeEventListener("error", useWelcomeFallback);
        welcomeStudentImage.src = fallbackWelcomeImage;
        welcomeStudentImage.alt = "RSEEN students celebrating academic achievement";
      }, { once: true });
      if (!welcomeStudentImage.getAttribute("src") || welcomeStudentImage.getAttribute("src").includes("rseen-welcome-students.b64")) {
        welcomeStudentImage.src = primaryWelcomeImage;
      }
      if (welcomeStudentImage.complete && welcomeStudentImage.naturalWidth === 0) {
        welcomeStudentImage.src = fallbackWelcomeImage;
      }
    }

    // The administrator shortcut stays discreetly hidden in the top-right of the welcome header.
    document.getElementById('admin-portal-btn')?.addEventListener('click', () => openPortal('admin'));
    document.getElementById('welcome-leadership-cta')?.addEventListener('click', () => {
      document.getElementById('open-leadership-dashboard')?.click();
    });
    document.getElementById('welcome-footer-login')?.addEventListener('click', () => openStudentLogin(false));
    document.getElementById('welcome-footer-register')?.addEventListener('click', () => openStudentLogin(true));
    const leadershipHome = document.querySelector('#home-screen .welcome-wrap');
    const leadershipDashboard = document.getElementById('leadership-dashboard');
    document.getElementById('open-leadership-dashboard')?.addEventListener('click', async () => {
      if (leadershipHome) leadershipHome.hidden = true;
      if (leadershipDashboard) leadershipDashboard.hidden = false;
      renderLeadershipCouncil().catch(error => console.warn('RSEEN leadership preview could not be refreshed:', error));
      window.scrollTo({top:0,behavior:'instant'});
    });
    document.getElementById('leadership-back-home')?.addEventListener('click', () => {
      if (leadershipDashboard) leadershipDashboard.hidden = true;
      if (leadershipHome) leadershipHome.hidden = false;
      window.scrollTo({top:0,behavior:'instant'});
    });
    const backBtns = document.querySelectorAll('#back-home-btn');
    backBtns.forEach(btn => btn.onclick = () => {
      showScreen(homeScreen);
    });
    const logoutButtons = [document.getElementById('logout-btn'), document.getElementById('sidebar-logout-btn')].filter(Boolean);
    const performLogout = async () => {
      logoutButtons.forEach(button => { button.disabled = true; button.textContent = 'Signing out…'; });
      try {
        await recordSecurityEvent("logout");
        // End only this device's session; other signed-in devices remain independent.
        const { error } = await supabaseClient.auth.signOut({ scope: 'local' });
        if (error) throw error;
        currentPortal = null;
        userData = null;
        activeStudentPanel = null;
        activeAssessmentInProgress = false;
        const sidebar = document.getElementById('sidebar');
        const backdrop = document.getElementById('sidebar-backdrop');
        if (sidebar) sidebar.classList.remove('is-open');
        if (backdrop) backdrop.hidden = true;
        if (sidebarNav) sidebarNav.innerHTML = '';
        if (panelContent) panelContent.innerHTML = '';
        if (panelTitle) panelTitle.textContent = '';
        if (userEmail) userEmail.textContent = '';
        showScreen(homeScreen);
        window.history.replaceState({}, document.title, window.location.pathname);
        homeScreen?.focus?.({ preventScroll: true });
      } catch (error) {
        renderMessage(error.message || 'Unable to sign out. Please try again.');
      } finally {
        logoutButtons.forEach(button => { button.disabled = false; button.textContent = '↪ Logout'; });
      }
    };
    logoutButtons.forEach(button => button.addEventListener('click', performLogout));

    const panelsBtn = document.getElementById('panels-btn');
    if (panelsBtn) {
      panelsBtn.onclick = () => {
        const sidebar = document.getElementById("sidebar");
        const backdrop = document.getElementById("sidebar-backdrop");
        const open = !sidebar?.classList.contains("is-open");
        sidebar?.classList.toggle("is-open", open);
        if (backdrop) backdrop.hidden = !open;
        panelsBtn.setAttribute("aria-expanded", String(open));
      };
    }
    const closeSidebarBtn = document.getElementById('sidebar-close-btn');
    if (closeSidebarBtn) {
      closeSidebarBtn.onclick = () => {
        document.getElementById('sidebar').classList.remove('is-open');
        document.getElementById('sidebar-backdrop').hidden = true;
      };
    }
    const backdrop = document.getElementById('sidebar-backdrop');
    if (backdrop) {
      backdrop.onclick = () => {
        document.getElementById('sidebar').classList.remove('is-open');
        backdrop.hidden = true;
      };
    }
    await renderLeadershipCouncil();
    const requestedPortal = new URLSearchParams(window.location.search).get("portal");
    if (requestedPortal === "admin" || requestedPortal === "student") openPortal(requestedPortal);

  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
