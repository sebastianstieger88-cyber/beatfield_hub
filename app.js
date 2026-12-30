import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

import { createPushReminders, preparePushWorker } from './push-reminders.js';
import { createWixIntegration } from './wix-integration.js';
import { createPermanentPlansUI } from './features/permanent-plans-ui.js';
import { createTrainingManagement } from './features/training-management-ui.js';
import { paidAmount, packageRevenue as bookingPackageRevenue } from './lib/revenue.js';
import { createWorkoutTimer } from './features/campus/timer/ui.js';
import { circuitEquipment, generateCircuit } from './lib/circuit-generator.js';
import { renderCircuitMap } from './lib/circuit-map.js';
import { createSpecialThumbnails } from './lib/special-thumbnails.js';
import { renderEventOverview } from './lib/event-overview.js';
import { readNavigationPreferences, writeNavigationPreferences } from './lib/navigation-preferences.js';
const config = window.APP_CONFIG || {};
const hasConfig = Boolean(config.supabaseUrl && config.supabaseAnonKey && config.siteUrl);
const ENABLE_OFFLINE_MODE = false;
const OFFLINE_CACHE_KEY = "beatfield-offline-cache-v2";
const OFFLINE_QUEUE_KEY = "beatfield-offline-queue-v2";
const SPECIALS_BUCKET = "campus-specials";
const MUSIC_BUCKET = "campus-music";
const CAMPUS_RECENT_KEY = "beatfield-campus-recent-v1";
const CAMPUS_SAVED_SEARCHES_KEY = "beatfield-campus-saved-searches-v1";
const CAMPUS_SAVED_WORKOUTS_KEY = "beatfield-campus-saved-workouts-v1";

const state = {
  supabase: null,
  session: null,
  profile: null,
  courses: [],
  seasons: [],
  seasonDraftDates: [],
  seasonBookings: [],
  sessionOverrides: [],
  sessionExclusions: [],
  trainers: [],
  trainerDirectory: [],
  invites: [],
  participants: [],
  trialRequests: [],
  dropInBookings: [],
  dropInSaving: false,
  exercises: [],
  finishers: [],
  warmups: [],
  music: [],
  specials: [],
  exerciseFavorites: [],
  finisherFavorites: [],
  warmupFavorites: [],
  specialFavorites: [],
  showArchivedDropIns: false,
  sessions: [],
  records: [],
  beatOutEntries: [],
  exerciseFilters: {
    search: "",
    category: "all",
    focus: "all",
    level: "all",
    equipment: "all",
    tag: "all",
  },
  exerciseSort: {
    field: "title",
    direction: "asc",
  },
  exerciseFavoritesOnly: false,
  exercisePinFavorites: false,
  exerciseSyncing: false,
  finisherSearch: "",
  finisherFavoritesOnly: false,
  finisherPinFavorites: false,
  finisherSyncing: false,
  warmupSearch: "",
  warmupFavoritesOnly: false,
  warmupPinFavorites: false,
  warmupSyncing: false,
  musicSearch: "",
  musicUploading: false,
  specialsSearch: "",
  specialsDescription: "",
  campusSearch: "",
  campusSearchType: "all",
  campusSavedSearches: loadCampusSavedSearches(),
  savedWorkouts: loadSavedWorkouts(),
  specialsFavoritesOnly: false,
  specialsPinFavorites: false,
  specialsSort: "updated_desc",
  specialsUploading: false,
  editingSpecialId: null,
  selectedCourseId: null,
  editingCourseId: null,
  editingSeasonId: null,
  selectedSeasonId: null,
  attendanceSeasonId: null,
  seasonFilter: "all",
  bookingSearch: "",
  bookingRenewalFilter: "all",
  bookingPackageFilter: "all",
  bookingSort: "name_asc",
  activeSection: null,
  editingBookingId: null,
  moveParticipantContext: null,
  selectedParticipantId: null,
  selectedExerciseId: null,
  attendanceStandaloneFocus: null,
  participantSearch: "",
  attendanceFilter: "all",
  attendanceFocusedSessionId: null,
  bookingStep: 0,
  bookingSaving: false,
  isOffline: !navigator.onLine,
  selectedFinisherId: null,
  selectedWarmupId: null,
  selectedMusicId: null,
  selectedSpecialId: null,
  deleteParticipantContext: null,
  workoutBuilder: {
    template: "circuit",
    title: "",
    focus: "",
    duration: "",
    notes: "",
    warmupId: "",
    finisherId: "",
    exerciseIds: Array.from({ length: 14 }, () => ""),
  },
  specialSignedUrls: {},
  musicSignedUrls: {},
  musicUrlLoadingId: null,
  specialUrlLoadingId: null,
  campusRecentItems: loadCampusRecentItems(),
  pendingActions: loadOfflineQueue(),
  optimisticVisibilityUntil: {
    courses: 0,
    trainerDirectory: 0,
    invites: 0,
    seasonBookings: 0,
    participants: 0,
    records: 0,
    beatOutEntries: 0,
  },
  acceptEmptyFetch: {
    courses: false,
    trainerDirectory: false,
    invites: false,
    seasonBookings: false,
    participants: false,
    records: false,
    beatOutEntries: false,
  },
};

const setupNotice = document.querySelector("#setupNotice");
const setupPanel = document.querySelector("#setupPanel");
const authPanel = document.querySelector("#authPanel");
const sessionPanel = document.querySelector("#sessionPanel");
const adminPanel = document.querySelector("#adminPanel");
const trialsPanel = document.querySelector("#trialsPanel");
const coursePanel = document.querySelector("#coursePanel");
const seasonPanel = document.querySelector("#seasonPanel");
const bookingPanel = document.querySelector("#bookingPanel");
const todayPanel = document.querySelector("#todayPanel");
const courseListPanel = document.querySelector("#courseListPanel");
const eventPanel = document.querySelector('#eventPanel');
const eventList = document.querySelector('#eventList');
const campusPanel = document.querySelector("#campusPanel");
const workoutBuilderPanel = document.querySelector("#workoutBuilderPanel");
const exercisePanel = document.querySelector("#exercisePanel");
const finisherPanel = document.querySelector("#finisherPanel");
const warmupPanel = document.querySelector("#warmupPanel");
const musicPanel = document.querySelector("#musicPanel");
const specialsPanel = document.querySelector("#specialsPanel");
const planningPanel = document.querySelector("#planningPanel");
const attendancePanel = document.querySelector("#attendancePanel");
const monthlyPanel = document.querySelector("#monthlyPanel");
const statsPanel = document.querySelector("#statsPanel");
const businessPanel = document.querySelector("#businessPanel");
const beatoutPanel = document.querySelector("#beatoutPanel");
const reportsPanel = document.querySelector("#reportsPanel");
const mainGrid = document.querySelector(".grid");
const appNav = document.querySelector(".app-nav");
const navToggleBtn = document.querySelector("#navToggleBtn");
const navLinks = Array.from(document.querySelectorAll(".nav-links a"));
const navGroups = Array.from(document.querySelectorAll(".nav-group"));
let navStorage;
try { navStorage = window.localStorage; } catch { /* Private browser storage can be disabled. */ }
const navPreferences = readNavigationPreferences(navStorage);
appNav?.classList.toggle('is-open', navPreferences.menuOpen);
navToggleBtn?.setAttribute('aria-expanded', String(navPreferences.menuOpen));
const loginForm = document.querySelector("#loginForm");
const signupForm = document.querySelector("#signupForm");
const resetForm = document.querySelector("#resetForm");
const updatePasswordForm = document.querySelector("#updatePasswordForm");
const logoutBtn = document.querySelector("#logoutBtn");
const heroLogoutBtn = document.querySelector("#heroLogoutBtn");
const inviteForm = document.querySelector("#inviteForm");
const trainerDirectoryForm = document.querySelector("#trainerDirectoryForm");
const courseForm = document.querySelector("#courseForm");
const seasonForm = document.querySelector("#seasonForm");
const seasonStartDateInput = document.querySelector("#seasonStartDateInput");
const saveSeasonBtn = document.querySelector("#saveSeasonBtn");
const cancelSeasonEditBtn = document.querySelector("#cancelSeasonEditBtn");
const generateSeasonDatesBtn = document.querySelector("#generateSeasonDatesBtn");
const clearSeasonDatesBtn = document.querySelector("#clearSeasonDatesBtn");
const addSeasonDateBtn = document.querySelector("#addSeasonDateBtn");
const seasonDateDraftInput = document.querySelector("#seasonDateDraftInput");
const seasonDatePreview = document.querySelector("#seasonDatePreview");
const seasonBookingForm = document.querySelector("#seasonBookingForm");
const saveBookingBtn = document.querySelector("#saveBookingBtn");
const cancelBookingEditBtn = document.querySelector("#cancelBookingEditBtn");
const bookingStartDateInput = document.querySelector("#bookingStartDateInput");
const participantForm = document.querySelector("#participantForm");
const participantFormNotice = document.querySelector("#participantFormNotice");
const sessionExclusionsCard = document.querySelector("#sessionExclusionsCard");
const sessionExclusionsList = document.querySelector("#sessionExclusionsList");
const openBookingPanelBtn = document.querySelector("#openBookingPanelBtn");
const trialForm = document.querySelector("#trialForm");
const dropInForm = document.querySelector("#dropInForm");
const toggleArchivedDropInsBtn = document.querySelector("#toggleArchivedDropInsBtn");
const inviteOutput = document.querySelector("#inviteOutput");
const inviteOutputCode = document.querySelector("#inviteOutputCode");
const inviteOutputLink = document.querySelector("#inviteOutputLink");
const copyInviteLinkBtn = document.querySelector("#copyInviteLinkBtn");
const attendanceDate = document.querySelector("#attendanceDate");
const attendanceSessionPicker = document.querySelector("#attendanceSessionPicker");
const attendanceSessionSelect = document.querySelector("#attendanceSessionSelect");
const monthPicker = document.querySelector("#monthPicker");
const participantSearch = document.querySelector("#participantSearch");
const trainerSelect = document.querySelector("#trainerSelect");
const deleteCourseBtn = document.querySelector("#deleteCourseBtn");
const cancelCourseEditBtn = document.querySelector("#cancelCourseEditBtn");
const bookingSeasonSelect = document.querySelector("#bookingSeasonSelect");
const bookingPackageSelect = document.querySelector("#bookingPackageSelect");
const attendanceSeasonSelect = document.querySelector("#attendanceSeasonSelect");
const trainerDirectoryList = document.querySelector("#trainerDirectoryList");
const seasonList = document.querySelector("#seasonList");
const bookingList = document.querySelector("#bookingList");
const bookingSearchInput = document.querySelector("#bookingSearchInput");
const bookingRenewalFilter = document.querySelector("#bookingRenewalFilter");
const bookingPackageFilter = document.querySelector("#bookingPackageFilter");
const bookingSortSelect = document.querySelector("#bookingSortSelect");
const resetBookingFiltersBtn = document.querySelector("#resetBookingFiltersBtn");
const bookingQuickAllBtn = document.querySelector("#bookingQuickAllBtn");
const bookingQuickRenewalBtn = document.querySelector("#bookingQuickRenewalBtn");
const bookingQuickTrainBtn = document.querySelector("#bookingQuickTrainBtn");
const bookingQuickBeatBtn = document.querySelector("#bookingQuickBeatBtn");
const bookingQuickRepeatBtn = document.querySelector("#bookingQuickRepeatBtn");
const bookingTableActiveInfo = document.querySelector("#bookingTableActiveInfo");
const seasonFilterAllBtn = document.querySelector("#seasonFilterAllBtn");
const seasonFilterPlannedBtn = document.querySelector("#seasonFilterPlannedBtn");
const seasonFilterActiveBtn = document.querySelector("#seasonFilterActiveBtn");
const seasonFilterClosedBtn = document.querySelector("#seasonFilterClosedBtn");
const moveParticipantModal = document.querySelector("#moveParticipantModal");
const moveParticipantForm = document.querySelector("#moveParticipantForm");
const moveParticipantText = document.querySelector("#moveParticipantText");
const moveParticipantTitle = document.querySelector("#moveParticipantTitle");
const moveParticipantTargetLabel = document.querySelector("#moveParticipantTargetLabel");
const moveParticipantTargetCourse = document.querySelector("#moveParticipantTargetCourse");
const moveParticipantSubmitBtn = document.querySelector("#moveParticipantSubmitBtn");
const closeMoveParticipantModalBtn = document.querySelector("#closeMoveParticipantModalBtn");
const cancelMoveParticipantBtn = document.querySelector("#cancelMoveParticipantBtn");
const trialCourseSelect = document.querySelector("#trialCourseSelect");
const dropInSessionSelect = document.querySelector("#dropInSessionSelect");
const inviteList = document.querySelector("#inviteList");
const courseList = document.querySelector("#courseList");
const trialCards = document.querySelector("#trialCards");
const dropInCards = document.querySelector("#dropInCards");
const exerciseCards = document.querySelector("#exerciseCards");
const exerciseFavoriteShelf = document.querySelector("#exerciseFavoriteShelf");
const exerciseFavoriteGrid = document.querySelector("#exerciseFavoriteGrid");
const finisherCards = document.querySelector("#finisherCards");
const warmupCards = document.querySelector("#warmupCards");
const musicCards = document.querySelector("#musicCards");
const specialsCards = document.querySelector("#specialsCards");
const campusOverviewGrid = document.querySelector("#campusOverviewGrid");
const campusRecentGrid = document.querySelector("#campusRecentGrid");
const campusSearchResults = document.querySelector("#campusSearchResults");
const campusSearch = document.querySelector("#campusSearch");
const campusActiveFilters = document.querySelector("#campusActiveFilters");
const campusSavedSearches = document.querySelector("#campusSavedSearches");
const campusSaveSearchBtn = document.querySelector("#campusSaveSearchBtn");
const campusResetSearchBtn = document.querySelector("#campusResetSearchBtn");
const exerciseSearch = document.querySelector("#exerciseSearch");
const finisherSearch = document.querySelector("#finisherSearch");
const warmupSearch = document.querySelector("#warmupSearch");
const specialsSearch = document.querySelector("#specialsSearch");
const specialsDescriptionFilter = document.querySelector('#specialsDescriptionFilter');
const musicSearch = document.querySelector("#musicSearch");
const specialsSortSelect = document.querySelector("#specialsSortSelect");
const exerciseCategoryFilter = document.querySelector("#exerciseCategoryFilter");
const exerciseFocusFilter = document.querySelector("#exerciseFocusFilter");
const exerciseLevelFilter = document.querySelector("#exerciseLevelFilter");
const exerciseEquipmentFilter = document.querySelector("#exerciseEquipmentFilter");
const exerciseTagFilter = document.querySelector("#exerciseTagFilter");
const exerciseSyncBtn = document.querySelector("#exerciseSyncBtn");
const exerciseSyncMeta = document.querySelector("#exerciseSyncMeta");
const finisherSyncBtn = document.querySelector("#finisherSyncBtn");
const finisherSyncMeta = document.querySelector("#finisherSyncMeta");
const warmupSyncBtn = document.querySelector("#warmupSyncBtn");
const warmupSyncMeta = document.querySelector("#warmupSyncMeta");
const specialsMeta = document.querySelector("#specialsMeta");
const musicMeta = document.querySelector("#musicMeta");
const musicPreviewCard = document.querySelector("#musicPreviewCard");
const musicUploadForm = document.querySelector("#musicUploadForm");
const musicUploadBtn = document.querySelector("#musicUploadBtn");
const musicFileInput = document.querySelector("#musicFileInput");
const specialsPreviewCard = document.querySelector("#specialsPreviewCard");
const specialsUploadForm = document.querySelector("#specialsUploadForm");
const specialsUploadBtn = document.querySelector("#specialsUploadBtn");
const specialsFileInput = document.querySelector("#specialsFileInput");
const specialsCancelEditBtn = document.querySelector("#specialsCancelEditBtn");
const specialsActiveFilters = document.querySelector("#specialsActiveFilters");
const specialsFavoriteFilterBtn = document.querySelector("#specialsFavoriteFilterBtn");
const specialsPinFavoritesBtn = document.querySelector("#specialsPinFavoritesBtn");
const specialsResetFiltersBtn = document.querySelector("#specialsResetFiltersBtn");
const exerciseActiveFilters = document.querySelector("#exerciseActiveFilters");
const exerciseFavoriteFilterBtn = document.querySelector("#exerciseFavoriteFilterBtn");
const exercisePinFavoritesBtn = document.querySelector("#exercisePinFavoritesBtn");
const exerciseResetFiltersBtn = document.querySelector("#exerciseResetFiltersBtn");
const finisherActiveFilters = document.querySelector("#finisherActiveFilters");
const finisherFavoriteFilterBtn = document.querySelector("#finisherFavoriteFilterBtn");
const finisherPinFavoritesBtn = document.querySelector("#finisherPinFavoritesBtn");
const finisherResetFiltersBtn = document.querySelector("#finisherResetFiltersBtn");
const warmupActiveFilters = document.querySelector("#warmupActiveFilters");
const warmupFavoriteFilterBtn = document.querySelector("#warmupFavoriteFilterBtn");
const warmupPinFavoritesBtn = document.querySelector("#warmupPinFavoritesBtn");
const warmupResetFiltersBtn = document.querySelector("#warmupResetFiltersBtn");
const exerciseTableBody = document.querySelector("#exerciseTableBody");
const finisherTableBody = document.querySelector("#finisherTableBody");
const warmupTableBody = document.querySelector("#warmupTableBody");
const specialsTableBody = document.querySelector("#specialsTableBody");
const musicTableBody = document.querySelector("#musicTableBody");
const planningPreview = document.querySelector("#planningPreview");
const planNextBtn = document.querySelector("#planNextBtn");
const planMonthBtn = document.querySelector("#planMonthBtn");
const todayCards = document.querySelector("#todayCards");
const todayInsights = document.querySelector("#todayInsights");
const jumpToTodayBtn = document.querySelector("#jumpToTodayBtn");
const focusNextCourseBtn = document.querySelector("#focusNextCourseBtn");
const participantTableBody = document.querySelector("#participantTableBody");
const participantCards = document.querySelector("#participantCards");
const participantSectionTitle = document.querySelector("#participantSectionTitle");
const courseActions = document.querySelector("#courseActions");
const monthlyCards = document.querySelector("#monthlyCards");
const monthlyCalendar = document.querySelector("#monthlyCalendar");
const statsCards = document.querySelector("#statsCards");
const businessCards = document.querySelector("#businessCards");
const businessInsights = document.querySelector("#businessInsights");
const beatoutCards = document.querySelector("#beatoutCards");
const beatoutHistory = document.querySelector("#beatoutHistory");
const reportPreview = document.querySelector("#reportPreview");
const mobileTodayBtn = document.querySelector("#mobileTodayBtn");
const mobileMonthBtn = document.querySelector("#mobileMonthBtn");
const mobileReportsBtn = document.querySelector("#mobileReportsBtn");
const mobileSessionSummary = document.querySelector("#mobileSessionSummary");
const statusHeadline = document.querySelector("#statusHeadline");
const statusText = document.querySelector("#statusText");
const statusMeta = document.querySelector("#statusMeta");
const offlineStatus = document.querySelector("#offlineStatus");
const backendStatus = document.querySelector("#backendStatus");
const userStatus = document.querySelector("#userStatus");
const sessionName = document.querySelector("#sessionName");
const sessionRole = document.querySelector("#sessionRole");
const sessionMode = document.querySelector("#sessionMode");
const markAllPresentBtn = document.querySelector("#markAllPresentBtn");
const markAllAbsentBtn = document.querySelector("#markAllAbsentBtn");
const exportBtn = document.querySelector("#exportBtn");
const exportMonthlyBtn = document.querySelector("#exportMonthlyBtn");
const exportLeaderboardBtn = document.querySelector("#exportLeaderboardBtn");
const exportTrainerReportBtn = document.querySelector("#exportTrainerReportBtn");
const emptyStateTemplate = document.querySelector("#emptyStateTemplate");
const participantProfileModal = document.querySelector("#participantProfileModal");
const participantProfileTitle = document.querySelector("#participantProfileTitle");
const participantProfileBody = document.querySelector("#participantProfileBody");
const closeParticipantProfileModalBtn = document.querySelector("#closeParticipantProfileModalBtn");
const exerciseDetailModal = document.querySelector("#exerciseDetailModal");
const exerciseDetailTitle = document.querySelector("#exerciseDetailTitle");
const exerciseDetailBody = document.querySelector("#exerciseDetailBody");
const closeExerciseDetailModalBtn = document.querySelector("#closeExerciseDetailModalBtn");
const finisherDetailModal = document.querySelector("#finisherDetailModal");
const finisherDetailTitle = document.querySelector("#finisherDetailTitle");
const finisherDetailBody = document.querySelector("#finisherDetailBody");
const closeFinisherDetailModalBtn = document.querySelector("#closeFinisherDetailModalBtn");
const warmupDetailModal = document.querySelector("#warmupDetailModal");
const warmupDetailTitle = document.querySelector("#warmupDetailTitle");
const warmupDetailBody = document.querySelector("#warmupDetailBody");
const closeWarmupDetailModalBtn = document.querySelector("#closeWarmupDetailModalBtn");
const specialDetailModal = document.querySelector("#specialDetailModal");
const musicDetailModal = document.querySelector("#musicDetailModal");
const specialDetailTitle = document.querySelector("#specialDetailTitle");
const musicDetailTitle = document.querySelector("#musicDetailTitle");
const specialDetailBody = document.querySelector("#specialDetailBody");
const musicDetailBody = document.querySelector("#musicDetailBody");
const closeSpecialDetailModalBtn = document.querySelector("#closeSpecialDetailModalBtn");
const closeMusicDetailModalBtn = document.querySelector("#closeMusicDetailModalBtn");
const deleteParticipantModal = document.querySelector("#deleteParticipantModal");
const deleteParticipantText = document.querySelector("#deleteParticipantText");
const deleteParticipantConfirmBtn = document.querySelector("#deleteParticipantConfirmBtn");
const deleteParticipantCancelBtn = document.querySelector("#deleteParticipantCancelBtn");
const closeDeleteParticipantModalBtn = document.querySelector("#closeDeleteParticipantModalBtn");
const workoutBuilderForm = document.querySelector("#workoutBuilderForm");
const workoutTemplateSelect = document.querySelector("#workoutTemplateSelect");
const workoutTitleInput = document.querySelector("#workoutTitleInput");
const workoutFocusInput = document.querySelector("#workoutFocusInput");
const workoutDurationInput = document.querySelector("#workoutDurationInput");
const workoutWarmupSelect = document.querySelector("#workoutWarmupSelect");
const workoutExerciseSelects = document.querySelector("#workoutExerciseSelects");
const workoutFinisherSelect = document.querySelector("#workoutFinisherSelect");
const workoutNotesInput = document.querySelector("#workoutNotesInput");
const workoutResetBtn = document.querySelector("#workoutResetBtn");
const workoutSaveBtn = document.querySelector("#workoutSaveBtn");
const workoutPdfBtn = document.querySelector("#workoutPdfBtn");
const workoutExcelBtn = document.querySelector("#workoutExcelBtn");
const workoutStationsTitle = document.querySelector("#workoutStationsTitle");
const workoutStationsMeta = document.querySelector("#workoutStationsMeta");
const workoutPreviewTitle = document.querySelector("#workoutPreviewTitle");
const workoutPreviewBody = document.querySelector("#workoutPreviewBody");
const workoutSavedList = document.querySelector("#workoutSavedList");
const contentPanels = [
  document.querySelector('#capacityPanel'),
  document.querySelector('#wixPanel'),
  authPanel,
  sessionPanel,
  adminPanel,
  coursePanel,
  seasonPanel,
  bookingPanel,
  todayPanel,
  document.querySelector("#timerPanel"),
  campusPanel,
  workoutBuilderPanel,
  trialsPanel,
  exercisePanel,
  finisherPanel,
  warmupPanel,
  musicPanel,
  specialsPanel,
  courseListPanel,
  eventPanel,
  attendancePanel,
  monthlyPanel,
  statsPanel,
  businessPanel,
  beatoutPanel,
  reportsPanel,
].filter(Boolean);

const wixIntegration = createWixIntegration({ getState: () => state, notify,
  refreshApp: async () => { await refreshVisibleData({ context: 'Wix import', silent: true }); render(); },
});
const permanentPlansUI = createPermanentPlansUI({getState:()=>state,notify});
const trainingManagement=createTrainingManagement({getState:()=>state,notify,refreshApp:async()=>{await fetchSupportData();render();}});

if (attendanceDate) {
  attendanceDate.value = getToday();
}

if (monthPicker) {
  monthPicker.value = getCurrentMonth();
}

loginForm?.addEventListener("submit", handleLogin);
signupForm?.addEventListener("submit", handleSignup);
resetForm?.addEventListener("submit", handleReset);
updatePasswordForm?.addEventListener("submit", handleUpdatePassword);
logoutBtn?.addEventListener("click", handleLogout);
heroLogoutBtn?.addEventListener("click", handleLogout);
inviteForm?.addEventListener("submit", handleInviteCreate);
trainerDirectoryForm?.addEventListener("submit", handleTrainerDirectoryCreate);
courseForm?.addEventListener("submit", handleCourseCreate);
seasonForm?.addEventListener("submit", handleSeasonCreate);
seasonStartDateInput?.addEventListener("keydown", (event) => {
  const allowedKeys = ["Tab", "Shift", "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"];
  if (!allowedKeys.includes(event.key)) {
    event.preventDefault();
  }
});
seasonStartDateInput?.addEventListener("focus", () => {
  seasonStartDateInput.showPicker?.();
});
seasonStartDateInput?.addEventListener("click", () => {
  seasonStartDateInput.showPicker?.();
});
seasonDateDraftInput?.addEventListener("keydown", (event) => {
  const allowedKeys = ["Tab", "Shift", "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"];
  if (!allowedKeys.includes(event.key)) {
    event.preventDefault();
  }
});
seasonDateDraftInput?.addEventListener("focus", () => {
  seasonDateDraftInput.showPicker?.();
});
seasonDateDraftInput?.addEventListener("click", () => {
  seasonDateDraftInput.showPicker?.();
});
bookingStartDateInput?.addEventListener("keydown", (event) => {
  const allowedKeys = ["Tab", "Shift", "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"];
  if (!allowedKeys.includes(event.key)) {
    event.preventDefault();
  }
});
bookingStartDateInput?.addEventListener("focus", () => {
  bookingStartDateInput.showPicker?.();
});
bookingStartDateInput?.addEventListener("click", () => {
  bookingStartDateInput.showPicker?.();
});
generateSeasonDatesBtn?.addEventListener("click", handleGenerateSeasonDates);
clearSeasonDatesBtn?.addEventListener("click", () => {
  state.seasonDraftDates = [];
  renderSeasonDateEditor();
});
addSeasonDateBtn?.addEventListener("click", handleAddSeasonDraftDate);
seasonBookingForm?.addEventListener("submit", handleSeasonBookingCreate);
document.querySelector("#bookingBackBtn")?.addEventListener("click", () => {
  if (!state.bookingSaving) showBookingStep(Math.max(0, state.bookingStep - 1));
});
document.querySelector("#bookingContactSelect")?.addEventListener("change", (event) => {
  if (!event.target.value) return;
  const [name, phone] = JSON.parse(event.target.value);
  seasonBookingForm.elements.fullName.value = name;
  seasonBookingForm.elements.phone.value = phone;
  document.querySelector("#bookingContactDetails").open = Boolean(phone);
});
seasonBookingForm?.addEventListener("input", () => clearBookingErrors());
seasonBookingForm?.addEventListener("change", () => {
  clearBookingErrors();
  updateBookingDaysHint();
});
cancelBookingEditBtn?.addEventListener("click", resetBookingForm);
cancelSeasonEditBtn?.addEventListener("click", resetSeasonForm);
deleteCourseBtn?.addEventListener("click", handleCourseDelete);
cancelCourseEditBtn?.addEventListener("click", () => {
  resetCourseForm();
  render();
});
participantForm?.addEventListener("submit", handleParticipantCreate);
openBookingPanelBtn?.addEventListener("click", () => {
  state.activeSection = "#bookingPanel";
  render();
});
trialForm?.addEventListener("submit", handleTrialCreate);
dropInForm?.addEventListener("submit", handleDropInCreate);
document.querySelector("#dropInProviderFilter")?.addEventListener("change", renderDropIns);
document.querySelector("#addSingleBookingBtn")?.addEventListener("click", () => {
  const course = getSelectedCourse();
  const session = course && (getAttendanceStandaloneFocusSession(course.id)
    || getSessionForCourseAndDate(course.id, getEffectiveAttendanceDate()));
  if (!session) return notify("Bitte zuerst einen geplanten Trainingstermin auswählen.", true);
  openSingleBookingForm(null, session.id);
});
exerciseSearch?.addEventListener("input", () => {
  state.exerciseFilters.search = exerciseSearch.value || "";
  renderExercises();
});
exerciseCategoryFilter?.addEventListener("change", () => {
  state.exerciseFilters.category = exerciseCategoryFilter.value || "all";
  renderExercises();
});
exerciseFocusFilter?.addEventListener("change", () => {
  state.exerciseFilters.focus = exerciseFocusFilter.value || "all";
  renderExercises();
});
exerciseLevelFilter?.addEventListener("change", () => {
  state.exerciseFilters.level = exerciseLevelFilter.value || "all";
  renderExercises();
});
exerciseEquipmentFilter?.addEventListener("change", () => {
  state.exerciseFilters.equipment = exerciseEquipmentFilter.value || "all";
  renderExercises();
});
exerciseTagFilter?.addEventListener("change", () => {
  state.exerciseFilters.tag = exerciseTagFilter.value || "all";
  renderExercises();
});
exerciseFavoriteFilterBtn?.addEventListener("click", () => {
  state.exerciseFavoritesOnly = !state.exerciseFavoritesOnly;
  renderExercises();
});
exercisePinFavoritesBtn?.addEventListener("click", () => {
  state.exercisePinFavorites = !state.exercisePinFavorites;
  renderExercises();
});
exerciseResetFiltersBtn?.addEventListener("click", () => {
  resetExerciseFilters();
  renderExercises();
});
exerciseSyncBtn?.addEventListener("click", handleExerciseSync);
finisherSearch?.addEventListener("input", () => {
  state.finisherSearch = finisherSearch.value || "";
  renderFinishers();
});
finisherFavoriteFilterBtn?.addEventListener("click", () => {
  state.finisherFavoritesOnly = !state.finisherFavoritesOnly;
  renderFinishers();
});
finisherPinFavoritesBtn?.addEventListener("click", () => {
  state.finisherPinFavorites = !state.finisherPinFavorites;
  renderFinishers();
});
finisherResetFiltersBtn?.addEventListener("click", () => {
  resetFinisherFilters();
  renderFinishers();
});
finisherSyncBtn?.addEventListener("click", handleFinisherSync);
warmupSearch?.addEventListener("input", () => {
  state.warmupSearch = warmupSearch.value || "";
  renderWarmups();
});
warmupFavoriteFilterBtn?.addEventListener("click", () => {
  state.warmupFavoritesOnly = !state.warmupFavoritesOnly;
  renderWarmups();
});
warmupPinFavoritesBtn?.addEventListener("click", () => {
  state.warmupPinFavorites = !state.warmupPinFavorites;
  renderWarmups();
});
warmupResetFiltersBtn?.addEventListener("click", () => {
  resetWarmupFilters();
  renderWarmups();
});
warmupSyncBtn?.addEventListener("click", handleWarmupSync);
musicSearch?.addEventListener("input", () => {
  state.musicSearch = musicSearch.value || "";
  renderMusic();
});
musicUploadForm?.addEventListener("submit", handleMusicUpload);
specialsDescriptionFilter?.addEventListener('change', () => {
  state.specialsDescription = specialsDescriptionFilter.value;
  renderSpecials();
});
specialsSearch?.addEventListener("input", () => {
  state.specialsSearch = specialsSearch.value || "";
  renderSpecials();
});
campusSearch?.addEventListener("input", () => {
  state.campusSearch = campusSearch.value || "";
  renderCampusOverview();
});
campusSaveSearchBtn?.addEventListener("click", handleCampusSaveSearch);
campusResetSearchBtn?.addEventListener("click", () => {
  resetCampusSearch();
  renderCampusOverview();
});
workoutTemplateSelect?.addEventListener("change", () => updateWorkoutBuilderTemplate(workoutTemplateSelect.value || "circuit"));
workoutTitleInput?.addEventListener("input", () => updateWorkoutBuilderField("title", workoutTitleInput.value || ""));
workoutFocusInput?.addEventListener("input", () => updateWorkoutBuilderField("focus", workoutFocusInput.value || ""));
workoutDurationInput?.addEventListener("input", () => updateWorkoutBuilderField("duration", workoutDurationInput.value || ""));
workoutWarmupSelect?.addEventListener("change", () => updateWorkoutBuilderField("warmupId", workoutWarmupSelect.value || ""));
workoutFinisherSelect?.addEventListener("change", () => updateWorkoutBuilderField("finisherId", workoutFinisherSelect.value || ""));
workoutNotesInput?.addEventListener("input", () => updateWorkoutBuilderField("notes", workoutNotesInput.value || ""));
workoutResetBtn?.addEventListener("click", resetWorkoutBuilder);
workoutSaveBtn?.addEventListener("click", saveCurrentWorkout);
workoutPdfBtn?.addEventListener("click", handleWorkoutPdfExport);
workoutExcelBtn?.addEventListener("click", handleWorkoutExcelExport);
specialsSortSelect?.addEventListener("change", () => {
  state.specialsSort = specialsSortSelect.value || "updated_desc";
  renderSpecials();
});
specialsFavoriteFilterBtn?.addEventListener("click", () => {
  state.specialsFavoritesOnly = !state.specialsFavoritesOnly;
  renderSpecials();
});
specialsPinFavoritesBtn?.addEventListener("click", () => {
  state.specialsPinFavorites = !state.specialsPinFavorites;
  renderSpecials();
});
specialsResetFiltersBtn?.addEventListener("click", () => {
  resetSpecialFilters();
  renderSpecials();
});
specialsUploadForm?.addEventListener("submit", handleSpecialUpload);
specialsCancelEditBtn?.addEventListener("click", resetSpecialForm);
toggleArchivedDropInsBtn?.addEventListener("click", () => {
  state.showArchivedDropIns = !state.showArchivedDropIns;
  renderDropIns();
});
moveParticipantForm?.addEventListener("submit", handleMoveParticipantSubmit);
closeMoveParticipantModalBtn?.addEventListener("click", closeMoveParticipantModal);
cancelMoveParticipantBtn?.addEventListener("click", closeMoveParticipantModal);
closeParticipantProfileModalBtn?.addEventListener("click", closeParticipantProfileModal);
participantProfileModal?.addEventListener("click", (event) => {
  if (event.target === participantProfileModal) {
    closeParticipantProfileModal();
  }
});
closeExerciseDetailModalBtn?.addEventListener("click", closeExerciseDetailModal);
exerciseDetailModal?.addEventListener("click", (event) => {
  if (event.target === exerciseDetailModal) {
    closeExerciseDetailModal();
  }
});
closeFinisherDetailModalBtn?.addEventListener("click", closeFinisherDetailModal);
finisherDetailModal?.addEventListener("click", (event) => {
  if (event.target === finisherDetailModal) {
    closeFinisherDetailModal();
  }
});
closeWarmupDetailModalBtn?.addEventListener("click", closeWarmupDetailModal);
warmupDetailModal?.addEventListener("click", (event) => {
  if (event.target === warmupDetailModal) {
    closeWarmupDetailModal();
  }
});
closeMusicDetailModalBtn?.addEventListener("click", closeMusicDetailModal);
musicDetailModal?.addEventListener("click", (event) => {
  if (event.target === musicDetailModal) {
    closeMusicDetailModal();
  }
});
closeSpecialDetailModalBtn?.addEventListener("click", closeSpecialDetailModal);
closeDeleteParticipantModalBtn?.addEventListener("click", closeDeleteParticipantModal);
deleteParticipantCancelBtn?.addEventListener("click", closeDeleteParticipantModal);
deleteParticipantConfirmBtn?.addEventListener("click", handleDeleteParticipantConfirm);
deleteParticipantModal?.addEventListener("click", (event) => {
  if (event.target === deleteParticipantModal) {
    closeDeleteParticipantModal();
  }
});
specialDetailModal?.addEventListener("click", (event) => {
  if (event.target === specialDetailModal) {
    closeSpecialDetailModal();
  }
});
seasonFilterAllBtn?.addEventListener("click", () => setSeasonFilter("all"));
seasonFilterPlannedBtn?.addEventListener("click", () => setSeasonFilter("geplant"));
seasonFilterActiveBtn?.addEventListener("click", () => setSeasonFilter("aktiv"));
seasonFilterClosedBtn?.addEventListener("click", () => setSeasonFilter("abgeschlossen"));
bookingSearchInput?.addEventListener("input", (event) => {
  state.bookingSearch = String(event.target.value || "");
  renderSeasonBookings();
});
bookingRenewalFilter?.addEventListener("change", (event) => {
  state.bookingRenewalFilter = String(event.target.value || "all");
  renderSeasonBookings();
});
bookingPackageFilter?.addEventListener("change", (event) => {
  state.bookingPackageFilter = String(event.target.value || "all");
  renderSeasonBookings();
});
bookingSortSelect?.addEventListener("change", (event) => {
  state.bookingSort = String(event.target.value || "name_asc");
  renderSeasonBookings();
});
resetBookingFiltersBtn?.addEventListener("click", () => {
  state.bookingSearch = "";
  state.bookingRenewalFilter = "all";
  state.bookingPackageFilter = "all";
  state.bookingSort = "name_asc";
  if (bookingSearchInput) {
    bookingSearchInput.value = "";
  }
  if (bookingRenewalFilter) {
    bookingRenewalFilter.value = "all";
  }
  if (bookingPackageFilter) {
    bookingPackageFilter.value = "all";
  }
  if (bookingSortSelect) {
    bookingSortSelect.value = "name_asc";
  }
  renderSeasonBookings();
});
bookingQuickAllBtn?.addEventListener("click", () => {
  state.bookingRenewalFilter = "all";
  state.bookingPackageFilter = "all";
  renderSeasonBookings();
});
bookingQuickRenewalBtn?.addEventListener("click", () => {
  state.bookingRenewalFilter = state.bookingRenewalFilter === "open" ? "all" : "open";
  renderSeasonBookings();
});
bookingQuickTrainBtn?.addEventListener("click", () => {
  state.bookingPackageFilter = state.bookingPackageFilter === "1x TRAIN" ? "all" : "1x TRAIN";
  renderSeasonBookings();
});
bookingQuickBeatBtn?.addEventListener("click", () => {
  state.bookingPackageFilter = state.bookingPackageFilter === "2x BEAT" ? "all" : "2x BEAT";
  renderSeasonBookings();
});
bookingQuickRepeatBtn?.addEventListener("click", () => {
  state.bookingPackageFilter = state.bookingPackageFilter === "3x REPEAT" ? "all" : "3x REPEAT";
  renderSeasonBookings();
});
attendanceDate?.addEventListener("change", render);
attendanceSessionSelect?.addEventListener("change", () => {
  if (!attendanceDate) {
    return;
  }
  attendanceDate.value = attendanceSessionSelect.value || getToday();
  render();
});
monthPicker?.addEventListener("change", render);
attendanceSeasonSelect?.addEventListener("change", () => {
  state.attendanceSeasonId = normalizeOptionalId(attendanceSeasonSelect.value);
  syncAttendanceDateWithSeasonSessions();
  render();
});
bookingPackageSelect?.addEventListener("change", syncBookingDayInputs);
seasonBookingForm?.addEventListener("change", (event) => {
  if (event.target instanceof HTMLInputElement && event.target.name === "selectedDays") {
    syncBookingDayInputs();
  }
});
participantSearch?.addEventListener("input", () => {
  state.participantSearch = participantSearch.value.trim().toLowerCase();
  renderParticipants();
  renderReportPreview();
});
markAllPresentBtn?.addEventListener("click", () => setAttendanceForAll(true));
markAllAbsentBtn?.addEventListener("click", () => setAttendanceForAll(false));
exportBtn?.addEventListener("click", exportSelectedCourseCsv);
exportMonthlyBtn?.addEventListener("click", exportMonthlyReportCsv);
exportLeaderboardBtn?.addEventListener("click", exportLeaderboardCsv);
exportTrainerReportBtn?.addEventListener("click", exportTrainerReportCsv);
planNextBtn?.addEventListener("click", () => createPlannedSessions("next"));
planMonthBtn?.addEventListener("click", () => createPlannedSessions("month"));
jumpToTodayBtn?.addEventListener("click", handleJumpToToday);
focusNextCourseBtn?.addEventListener("click", () => scrollToSection("#courseListPanel"));
document.querySelector("#attendanceFilterAll")?.addEventListener("click", () => setParticipantFilter("all"));
document.querySelector("#attendanceFilterOpen")?.addEventListener("click", () => setParticipantFilter("open"));
document.querySelector("#clearParticipantSearch")?.addEventListener("click", () => {
  participantSearch.value = "";
  state.participantSearch = "";
  renderParticipants();
  renderReportPreview();
  participantSearch.focus();
});
document.querySelector("#dismissActionToast")?.addEventListener("click", () => {
  document.querySelector("#actionToast")?.classList.add("hidden");
});
copyInviteLinkBtn?.addEventListener("click", handleCopyInviteLink);
navToggleBtn?.addEventListener("click", toggleMobileNav);
mobileTodayBtn?.addEventListener("click", () => setActiveSection("#attendancePanel"));
mobileMonthBtn?.addEventListener("click", () => setActiveSection("#monthlyPanel"));
mobileReportsBtn?.addEventListener("click", () => setActiveSection("#reportsPanel"));
navLinks.forEach((link) => {
  link.addEventListener("click", (event) => {
    event.preventDefault();
    setActiveSection(link.getAttribute("href"));
    closeCompactNavigation();
  });
});
navGroups.forEach((group) => {
  group.addEventListener("toggle", () => {
    if (group.classList.contains('hidden') || !group.dataset.navStateRestored) return;
    if (!group.open) {
      saveNavigationState();
      return;
    }

    navGroups.forEach((otherGroup) => {
      if (otherGroup !== group) {
        otherGroup.open = false;
      }
    });
    saveNavigationState();
  });
});
window.addEventListener("online", handleConnectivityChange);
window.addEventListener("offline", handleConnectivityChange);

const pushReminders = createPushReminders({ getState: () => state, notify, openSession: openTodaySession });
const specialThumbnails = createSpecialThumbnails({
  getUrl: id => ensureSpecialSignedUrl(id),
  getVersion: id => { const special = getSpecialById(id); return `${special?.storage_path}:${special?.updated_at || special?.created_at}:${special?.file_size}`; },
  getScope: () => state.session?.user?.id || null,
});
document.querySelector('#openPushSettingsBtn')?.addEventListener('click', () => scrollToSection('#sessionPanel'));
const workoutTimer = createWorkoutTimer({root: document.querySelector("#timerPanel"), getContext: () => ({userId: state.session?.user?.id && ["admin", "trainer"].includes(state.profile?.role) ? state.session.user.id : null, client: state.supabase, isAdmin: isAdmin()}), notify});
window.BEATFIELD_TIMER = {loadWorkout: input => workoutTimer.loadWorkout(input)};

initialize();

async function initialize() {
  if (ENABLE_OFFLINE_MODE) {
    registerServiceWorker();
  } else {
    await clearLegacyOfflineState();
  }
  void preparePushWorker().catch(() => {});

  if (!hasConfig) {
    setupNotice.classList.remove("hidden");
    statusHeadline.textContent = "Setup erforderlich";
    statusText.textContent = "Bitte zuerst Supabase in config.js konfigurieren.";
    backendStatus.textContent = "config.js unvollständig";
    render();
    return;
  }

  applyInviteCodeFromUrl();

  state.supabase = createClient(config.supabaseUrl, config.supabaseAnonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });

  const sessionResult = await state.supabase.auth.getSession();
  state.session = sessionResult.data.session;

  state.supabase.auth.onAuthStateChange(async (event, session) => {
    const sameUser = Boolean(session?.user?.id && session.user.id === state.session?.user?.id);
    state.session = session;
    if (event === "TOKEN_REFRESHED" || (event === "SIGNED_IN" && sameUser)) {
      render();
      updateActiveNavLink();
      return;
    }
    await loadProtectedData();
    await flushOfflineQueue();
    render();
    applyRoleLanding();
  });

  await loadProtectedData();
  await flushOfflineQueue();
  render();
  applyRoleLanding();
  updateActiveNavLink();
}

// Brief switches to another app should preserve the coach's current workflow.
let appHiddenAt = null;
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') {
    appHiddenAt = Date.now();
    return;
  }
  const elapsed = appHiddenAt === null ? 0 : Date.now() - appHiddenAt;
  appHiddenAt = null;
  if (elapsed >= 120000 && state.session && state.profile) {
    applyRoleLanding();
    updateActiveNavLink();
  }
});

async function loadProtectedData() {
  if (!state.session || !state.supabase) {
    resetProtectedState();
    return;
  }

  if (ENABLE_OFFLINE_MODE) {
    hydrateFromOfflineCache();
  }
  state.selectedSeasonId = null;
  state.attendanceSeasonId = null;
  if (state.courses.length) {
    markOptimisticVisibility("courses", 60000);
  }
  if (state.trainerDirectory.length) {
    markOptimisticVisibility("trainerDirectory", 60000);
  }
  if (state.invites.length) {
    markOptimisticVisibility("invites", 60000);
  }

    if (state.isOffline) {
      notify("Offline-Modus aktiv. Letzte geladene Daten werden verwendet.");
      return;
    }

  await fetchProfile();
  await fetchVisibleCourses();
  await fetchSupportData();
  persistOfflineCache();
}

async function fetchProfile() {
  const { data, error } = await state.supabase
    .from("profiles")
    .select("user_id, full_name, role")
    .eq("user_id", state.session.user.id)
    .single();

  if (error) {
    notify(error.message, true);
    state.profile = null;
    return;
  }

  state.profile = data;
}

async function fetchVisibleCourses() {
  let query = state.supabase
    .from("courses")
    .select("id, name, location, weekday, time, trainer_id, trainer_directory_id, special_date")
    .order("weekday")
    .order("time");

  if (state.profile?.role === "trainer") {
    query = query.eq("trainer_id", state.session.user.id);
  }

  const { data, error } = await query;
  if (error) {
    notify(error.message, true);
    return;
  }

  const mappedCourses = (data || []).map((course) => ({
    ...course,
    weekday: normalizeWeekdayLabel(course.weekday),
  }));

  if (shouldPreserveFetchedList("courses", state.courses, mappedCourses)) {
    return;
  }

  state.courses = mappedCourses;
  state.acceptEmptyFetch.courses = false;

  if (!state.selectedCourseId || !state.courses.some((course) => course.id === state.selectedCourseId)) {
    state.selectedCourseId = state.courses[0]?.id || null;
  }
}

async function fetchSupportData() {
  await trainingManagement.refresh();
  state.attendanceSeasonId = state.seasons.some((season) => season.id === state.attendanceSeasonId)
    ? state.attendanceSeasonId
    : null;
  const courseIds = state.courses.map((course) => course.id);
  const seasonsQuery = state.supabase
    .from("seasons")
    .select("id, name, start_date, end_date, status, created_at")
    .order("start_date", { ascending: false });

  const seasonBookingsQuery = state.supabase
    .from("season_bookings")
    .select("id, season_id, full_name, phone, package_type, contact_status, free_seasons_redeemed, counts_for_level_up, selected_days, start_date, created_at, paid_amount")
    .order("created_at", { ascending: false });

  const trainerQuery = state.supabase
    .from("profiles")
    .select("user_id, full_name, role")
    .in("role", ["admin", "trainer"])
    .order("full_name");

  const trainerDirectoryQuery = state.supabase
    .from("trainer_directory")
    .select("id, full_name, email, phone, linked_user_id")
    .order("full_name");

  const inviteQuery = isAdmin()
    ? state.supabase
      .from("invite_codes")
      .select("id, code, role, active, used_at, created_at, invited_email, trainer_directory_id")
      .order("created_at", { ascending: false })
    : Promise.resolve({ data: [], error: null });

  const participantsQuery = courseIds.length
    ? state.supabase
      .from("participants")
      .select("id, course_id, full_name, phone, created_at, season_id, season_booking_id")
      .in("course_id", courseIds)
      .order("full_name")
    : Promise.resolve({ data: [], error: null });

  const sessionsQuery = courseIds.length
    ? state.supabase
      .from("attendance_sessions")
      .select("id, course_id, session_date, season_id")
      .in("course_id", courseIds)
      .order("session_date")
    : Promise.resolve({ data: [], error: null });

  const trialsQuery = courseIds.length
    ? state.supabase
      .from("trial_requests")
      .select("id, course_id, attendance_session_id, full_name, email, phone, status, notes, created_at, converted_participant_id")
      .in("course_id", courseIds)
      .order("created_at", { ascending: false })
    : Promise.resolve({ data: [], error: null });

    const dropInQuery = courseIds.length
      ? state.supabase
        .from("drop_in_bookings")
        .select("*")
        .in("course_id", courseIds)
        .order("created_at", { ascending: false })
    : Promise.resolve({ data: [], error: null });

  const exerciseQuery = state.supabase
    .from("exercise_library")
    .select("id, notion_page_id, title, body_regions, movement_family, movement_patterns, muscle_groups, load_profile, coachability, usage_context, notion_favorite, joint_load, tested, easier_variant, harder_variant, difficulty, setup_effort, contraindications, outdoor_fit, category, focus, level, equipment, equipment_items, coaching_cues, technique_cues, progression, regression, common_errors, correction, variants, description, video_url, source_url, tags, notion_last_edited_at, notion_archived, synced_at")
    .order("title");

  const finisherQuery = state.supabase
    .from("finisher_library")
    .select("id, notion_page_id, title, finisher_type, duration_minutes, intensity, format, group_size, outdoor_suitable, scaling, notion_favorite, focus_areas, category, focus, level, equipment, coaching_cues, description, video_url, source_url, tags, notion_last_edited_at, notion_archived, synced_at")
    .order("title");

  const warmupQuery = state.supabase
    .from("warmup_library")
    .select("id, notion_page_id, title, warmup_type, duration_minutes, intensity, complexity, space_requirement, participant_count, weather_fit, goals, focus_areas, category, focus, level, equipment, coaching_cues, description, video_url, source_url, tags, notion_last_edited_at, notion_archived, synced_at")
    .order("title");

  const musicQuery = state.supabase
    .from("campus_music")
    .select("id, title, description, file_name, storage_path, mime_type, file_size, created_at, updated_at, uploaded_by")
    .order("updated_at", { ascending: false });

  const specialsQuery = state.supabase
    .from("campus_specials")
    .select("id, title, description, file_name, storage_path, mime_type, file_size, created_at, updated_at, uploaded_by")
    .order("updated_at", { ascending: false });

  const exerciseFavoritesQuery = state.session?.user?.id
    ? state.supabase
      .from("exercise_favorites")
      .select("exercise_id")
      .eq("user_id", state.session.user.id)
    : Promise.resolve({ data: [], error: null });

  const finisherFavoritesQuery = state.session?.user?.id
    ? state.supabase
      .from("finisher_favorites")
      .select("finisher_id")
      .eq("user_id", state.session.user.id)
    : Promise.resolve({ data: [], error: null });

  const warmupFavoritesQuery = state.session?.user?.id
    ? state.supabase
      .from("warmup_favorites")
      .select("warmup_id")
      .eq("user_id", state.session.user.id)
    : Promise.resolve({ data: [], error: null });

  const specialFavoritesQuery = state.session?.user?.id
    ? state.supabase
      .from("special_favorites")
      .select("special_id")
      .eq("user_id", state.session.user.id)
    : Promise.resolve({ data: [], error: null });

  const savedWorkoutsQuery = state.session?.user?.id
    ? state.supabase
      .from("campus_workouts")
      .select("id, user_id, title, template, focus, duration, notes, warmup_id, finisher_id, exercise_ids, created_at, updated_at")
      .eq("user_id", state.session.user.id)
      .order("updated_at", { ascending: false })
    : Promise.resolve({ data: [], error: null });

  const [seasonResult, seasonBookingResult, trainerResult, trainerDirectoryResult, inviteResult, participantResult, sessionResult, trialResult, dropInResult, exerciseResult, finisherResult, warmupResult, musicResult, specialsResult, exerciseFavoritesResult, finisherFavoritesResult, warmupFavoritesResult, specialFavoritesResult, savedWorkoutsResult] = await Promise.all([
    seasonsQuery,
    seasonBookingsQuery,
    trainerQuery,
    trainerDirectoryQuery,
    inviteQuery,
    participantsQuery,
    sessionsQuery,
    trialsQuery,
    dropInQuery,
    exerciseQuery,
    finisherQuery,
    warmupQuery,
    musicQuery,
    specialsQuery,
    exerciseFavoritesQuery,
    finisherFavoritesQuery,
    warmupFavoritesQuery,
    specialFavoritesQuery,
    savedWorkoutsQuery,
  ]);

  if (seasonResult.error) {
    notify(getFriendlySupabaseMessage(seasonResult.error, "Seasons konnten nicht geladen werden."), true);
  }
  if (seasonBookingResult.error) {
    notify(getFriendlySupabaseMessage(seasonBookingResult.error, "Buchungen konnten nicht geladen werden."), true);
  }
  if (trainerResult.error) {
    notify(trainerResult.error.message, true);
  }
  if (trainerDirectoryResult.error) {
    notify(getFriendlySupabaseMessage(trainerDirectoryResult.error, "Trainerverzeichnis konnte nicht geladen werden."), true);
  }
  if (inviteResult.error) {
    notify(getFriendlySupabaseMessage(inviteResult.error, "Einladungen konnten nicht geladen werden."), true);
  }
  if (participantResult.error) {
    notify(participantResult.error.message, true);
  }
  if (sessionResult.error) {
    notify(sessionResult.error.message, true);
  }
  if (trialResult.error) {
    notify(trialResult.error.message, true);
  }
  if (dropInResult.error) {
    notify(dropInResult.error.message, true);
  }
  if (exerciseResult.error) {
    notify(getFriendlySupabaseMessage(exerciseResult.error, "Übungen konnten nicht geladen werden."), true);
  }
  if (finisherResult.error) {
    notify(getFriendlySupabaseMessage(finisherResult.error, "Finisher konnten nicht geladen werden."), true);
  }
  if (warmupResult.error) {
    notify(getFriendlySupabaseMessage(warmupResult.error, "Warm-Ups konnten nicht geladen werden."), true);
  }
  if (musicResult.error) {
    notify(getFriendlySupabaseMessage(musicResult.error, "Musik konnte nicht geladen werden."), true);
  }
  if (specialsResult.error) {
    notify(getFriendlySupabaseMessage(specialsResult.error, "Specials konnten nicht geladen werden."), true);
  }
  if (exerciseFavoritesResult.error) {
    notify(getFriendlySupabaseMessage(exerciseFavoritesResult.error, "Übungsfavoriten konnten nicht geladen werden."), true);
  }
  if (finisherFavoritesResult.error) {
    notify(getFriendlySupabaseMessage(finisherFavoritesResult.error, "Finisher-Favoriten konnten nicht geladen werden."), true);
  }
  if (warmupFavoritesResult.error) {
    notify(getFriendlySupabaseMessage(warmupFavoritesResult.error, "Warm-Up-Favoriten konnten nicht geladen werden."), true);
  }
  if (specialFavoritesResult.error) {
    notify(getFriendlySupabaseMessage(specialFavoritesResult.error, "Special-Favoriten konnten nicht geladen werden."), true);
  }
  if (savedWorkoutsResult.error) {
    notify(getFriendlySupabaseMessage(savedWorkoutsResult.error, "Gespeicherte Workouts konnten nicht geladen werden."), true);
  }
  if (seasonResult.error) {
    notify(getFriendlySupabaseMessage(seasonResult.error, "Seasons konnten nicht geladen werden."), true);
  }
  if (seasonBookingResult.error) {
    notify(getFriendlySupabaseMessage(seasonBookingResult.error, "Buchungen konnten nicht geladen werden."), true);
  }
  if (participantResult.error) {
    notify(getFriendlySupabaseMessage(participantResult.error, "Teilnehmer konnten nicht geladen werden."), true);
  }

  if (!seasonResult.error) {
    state.seasons = seasonResult.data || [];
  }
  if (!seasonBookingResult.error) {
    const nextSeasonBookings = seasonBookingResult.data || [];
    if ((state.optimisticVisibilityUntil.seasonBookings || 0) > Date.now()) {
      state.seasonBookings = mergeOptimisticItems(state.seasonBookings, nextSeasonBookings);
      state.acceptEmptyFetch.seasonBookings = false;
    } else if (!shouldPreserveFetchedList("seasonBookings", state.seasonBookings, nextSeasonBookings)) {
      state.seasonBookings = nextSeasonBookings;
      state.acceptEmptyFetch.seasonBookings = false;
    }
  }
  if (!trainerResult.error) {
    state.trainers = trainerResult.data || [];
  }
  if (!trainerDirectoryResult.error) {
    const nextTrainerDirectory = trainerDirectoryResult.data || [];
    if (!shouldPreserveFetchedList("trainerDirectory", state.trainerDirectory, nextTrainerDirectory)) {
      state.trainerDirectory = nextTrainerDirectory;
      state.acceptEmptyFetch.trainerDirectory = false;
    }
  }
  if (!inviteResult.error) {
    const nextInvites = inviteResult.data || [];
    if (!shouldPreserveFetchedList("invites", state.invites, nextInvites)) {
      state.invites = nextInvites;
      state.acceptEmptyFetch.invites = false;
    }
  }
  if (!participantResult.error) {
    const nextParticipants = participantResult.data || [];
    if ((state.optimisticVisibilityUntil.participants || 0) > Date.now()) {
      state.participants = mergeOptimisticItems(state.participants, nextParticipants);
      state.acceptEmptyFetch.participants = false;
    } else if (!shouldPreserveFetchedList("participants", state.participants, nextParticipants)) {
      state.participants = nextParticipants;
      state.acceptEmptyFetch.participants = false;
    }
  }
  if (!sessionResult.error) {
    state.sessions = sessionResult.data || [];
  }
  if (!trialResult.error) {
    state.trialRequests = trialResult.data || [];
  }
  if (!dropInResult.error) {
    state.dropInBookings = dropInResult.data || [];
  }
  if (!exerciseResult.error) {
    state.exercises = (exerciseResult.data || []).filter((exercise) => !exercise.notion_archived);
  }
  if (!finisherResult.error) {
    state.finishers = (finisherResult.data || []).filter((finisher) => !finisher.notion_archived);
  }
  if (!warmupResult.error) {
    state.warmups = (warmupResult.data || []).filter((warmup) => !warmup.notion_archived);
  }
  if (!musicResult.error) {
    state.music = musicResult.data || [];
  }
  if (!specialsResult.error) {
    state.specials = specialsResult.data || [];
  }
  if (!exerciseFavoritesResult.error) {
    state.exerciseFavorites = exerciseFavoritesResult.data || [];
  }
  if (!finisherFavoritesResult.error) {
    state.finisherFavorites = finisherFavoritesResult.data || [];
  }
  if (!warmupFavoritesResult.error) {
    state.warmupFavorites = warmupFavoritesResult.data || [];
  }
  if (!specialFavoritesResult.error) {
    state.specialFavorites = specialFavoritesResult.data || [];
  }
  if (!savedWorkoutsResult.error) {
    const remoteSavedWorkouts = (savedWorkoutsResult.data || []).map(mapSavedWorkoutRow);
    state.savedWorkouts = remoteSavedWorkouts;
    const mergedSavedWorkouts = await syncLocalSavedWorkoutsToSupabase(remoteSavedWorkouts);
    if (Array.isArray(mergedSavedWorkouts)) {
      state.savedWorkouts = mergedSavedWorkouts;
    }
    persistSavedWorkouts();
  }

  if (state.profile?.role === "trainer") {
    const visibleParticipantBookingIds = new Set(
      state.participants
        .map((participant) => participant.season_booking_id)
        .filter(Boolean),
    );
    const visibleSeasonIds = new Set(
      [
        ...state.participants.map((participant) => participant.season_id).filter(Boolean),
        ...state.sessions.map((session) => session.season_id).filter(Boolean),
      ],
    );

    if (visibleParticipantBookingIds.size) {
      state.seasonBookings = state.seasonBookings.filter((booking) => visibleParticipantBookingIds.has(booking.id));
    }
    if (visibleSeasonIds.size) {
      state.seasons = state.seasons.filter((season) => visibleSeasonIds.has(season.id));
    }
  }

  const bookingIds = state.seasonBookings.map((booking) => booking.id);
  const sessionOverrideResult = bookingIds.length
    ? await state.supabase
      .from("session_overrides")
      .select("id, season_booking_id, participant_id, source_session_id, target_session_id, created_at")
      .in("season_booking_id", bookingIds)
      .order("created_at", { ascending: false })
    : { data: [], error: null };

  const sessionIds = state.sessions.map((session) => session.id);
  const sessionExclusionResult = sessionIds.length
    ? await state.supabase
      .from("session_exclusions")
      .select("id, session_id, participant_id, season_booking_id, created_at")
      .in("session_id", sessionIds)
      .order("created_at", { ascending: false })
    : { data: [], error: null };

  if (sessionOverrideResult.error) {
    notify(getFriendlySupabaseMessage(sessionOverrideResult.error, "Termin-Umbuchungen konnten nicht geladen werden."), true);
  } else {
    state.sessionOverrides = sessionOverrideResult.data || [];
  }

  if (sessionExclusionResult.error) {
    notify(getFriendlySupabaseMessage(sessionExclusionResult.error, "Termin-Ausschlüsse konnten nicht geladen werden."), true);
  } else {
    state.sessionExclusions = sessionExclusionResult.data || [];
  }

  if (state.selectedSeasonId && !state.seasons.some((season) => season.id === state.selectedSeasonId)) {
    state.selectedSeasonId = null;
  }

  if (!sessionIds.length) {
    state.records = [];
    state.beatOutEntries = [];
    state.sessionExclusions = [];
    return;
  }

  const recordResult = await state.supabase
    .from("attendance_records")
    .select("session_id, participant_id, present")
    .in("session_id", sessionIds);

  if (recordResult.error) {
    notify(recordResult.error.message, true);
    return;
  }

  const nextRecords = recordResult.data || [];
  if ((state.optimisticVisibilityUntil.records || 0) > Date.now()) {
    state.records = mergeAttendanceRecords(state.records, nextRecords);
    state.acceptEmptyFetch.records = false;
  } else if (!shouldPreserveFetchedList("records", state.records, nextRecords)) {
    state.records = nextRecords;
    state.acceptEmptyFetch.records = false;
  }

  const beatOutResult = await state.supabase
    .from("beat_out_entries")
    .select("id, session_id, participant_id, season_booking_id, created_at")
    .in("session_id", sessionIds);

  if (beatOutResult.error) {
    notify(getFriendlySupabaseMessage(beatOutResult.error, "BEAT-OUTs konnten nicht geladen werden."), true);
    state.beatOutEntries = [];
  } else {
    const nextBeatOutEntries = beatOutResult.data || [];
    if ((state.optimisticVisibilityUntil.beatOutEntries || 0) > Date.now()) {
      state.beatOutEntries = mergeBeatOutEntries(state.beatOutEntries, nextBeatOutEntries);
      state.acceptEmptyFetch.beatOutEntries = false;
    } else if (!shouldPreserveFetchedList("beatOutEntries", state.beatOutEntries, nextBeatOutEntries)) {
      state.beatOutEntries = nextBeatOutEntries;
      state.acceptEmptyFetch.beatOutEntries = false;
    }
  }
}

async function handleLogin(event) {
  event.preventDefault();

  if (!state.supabase) {
    return;
  }

  const formData = new FormData(loginForm);
  const { error } = await state.supabase.auth.signInWithPassword({
    email: String(formData.get("email")).trim(),
    password: String(formData.get("password")),
  });

  if (error) {
    notify(error.message, true);
    return;
  }

  loginForm.reset();
  notify("Login erfolgreich.");
}

async function handleSignup(event) {
  event.preventDefault();

  if (!state.supabase) {
    return;
  }

  const formData = new FormData(signupForm);
  const { error } = await state.supabase.auth.signUp({
    email: String(formData.get("email")).trim(),
    password: String(formData.get("password")),
    options: {
      emailRedirectTo: config.siteUrl,
      data: {
        full_name: String(formData.get("fullName")).trim(),
        invite_code: String(formData.get("inviteCode")).trim(),
      },
    },
  });

  if (error) {
    notify(error.message, true);
    return;
  }

  signupForm.reset();
  notify("Konto angelegt. Bitte E-Mail bestätigen, falls Supabase Confirmation aktiv ist.");
}

async function handleReset(event) {
  event.preventDefault();

  if (!state.supabase) {
    return;
  }

  const formData = new FormData(resetForm);
  const email = String(formData.get("email")).trim();
  const { error } = await state.supabase.auth.resetPasswordForEmail(email, {
    redirectTo: config.siteUrl,
  });

  if (error) {
    notify(error.message, true);
    return;
  }

  resetForm.reset();
  notify("Reset-Mail wurde versendet.");
}

async function handleLogout() {
  if (!state.supabase) {
    return;
  }

  if (!await pushReminders.beforeLogout()) return;
  await state.supabase.auth.signOut();
  notify("Du wurdest ausgeloggt.");
}

async function handleUpdatePassword(event) {
  event.preventDefault();

  if (!state.supabase || !state.session) {
    return;
  }

  const formData = new FormData(updatePasswordForm);
  const { error } = await state.supabase.auth.updateUser({
    password: String(formData.get("password")),
  });

  if (error) {
    notify(error.message, true);
    return;
  }

  updatePasswordForm.reset();
  window.history.replaceState({}, "", config.siteUrl);
  notify("Passwort wurde aktualisiert.");
  render();
}

async function handleInviteCreate(event) {
  event.preventDefault();

  if (!isAdmin()) {
    return;
  }

  const formData = new FormData(inviteForm);
  const code = String(formData.get("code")).trim() || generateInviteCode();
  const role = String(formData.get("role"));

  const inviteInsertResult = await state.supabase
    .from("invite_codes")
    .insert({
      code,
      role,
      created_by: state.session.user.id,
    })
    .select("id, code, role, active, used_at, created_at, invited_email, trainer_directory_id")
    .single();

  if (inviteInsertResult.error) {
    notify(inviteInsertResult.error.message, true);
    return;
  }

  state.invites = [
    inviteInsertResult.data,
    ...state.invites.filter((invite) => invite.id !== inviteInsertResult.data.id),
  ].sort((left, right) => String(right.created_at || "").localeCompare(String(left.created_at || "")));
  markOptimisticVisibility("invites");
  state.acceptEmptyFetch.invites = false;

  inviteForm.reset();
  showInviteOutput(code);
  renderInvites();
  persistOfflineCache();
  render();
  notify(`Einladungscode ${code} wurde erstellt.`);

  try {
    await refreshVisibleData({ context: "Invite refresh" });
  } catch {}
}

async function handleTrainerDirectoryCreate(event) {
  event.preventDefault();

  try {
    if (!isAdmin()) {
      return;
    }

    const formData = new FormData(trainerDirectoryForm);
    const fullName = String(formData.get("fullName")).trim();
    const email = String(formData.get("email")).trim().toLowerCase();
    const phone = String(formData.get("phone")).trim();
    const prepareLogin = formData.get("prepareLogin") === "on";

    if (prepareLogin && !email) {
      notify("Bitte eine E-Mail eintragen, wenn direkt ein Trainerzugang vorbereitet werden soll.", true);
      return;
    }

    const trainerInsertResult = await state.supabase
      .from("trainer_directory")
      .insert({
        full_name: fullName,
        email: email || null,
        phone: phone || null,
      })
      .select("id, full_name, email, phone, linked_user_id")
      .single();

    if (trainerInsertResult.error) {
      notify(getFriendlySupabaseMessage(trainerInsertResult.error, "Trainer konnte nicht angelegt werden."), true);
      return;
    }

    const trainerDirectoryId = trainerInsertResult.data.id;
    state.trainerDirectory = [
      trainerInsertResult.data,
      ...state.trainerDirectory.filter((entry) => entry.id !== trainerDirectoryId),
    ].sort((left, right) => String(left.full_name || "").localeCompare(String(right.full_name || "")));
    markOptimisticVisibility("trainerDirectory");
    state.acceptEmptyFetch.trainerDirectory = false;

    let inviteCode = null;
    if (prepareLogin) {
      inviteCode = generateInviteCode();
      const inviteResult = await state.supabase
        .from("invite_codes")
        .insert({
          code: inviteCode,
          role: "trainer",
          created_by: state.session.user.id,
          invited_email: email,
          trainer_directory_id: trainerDirectoryId,
        });

      if (inviteResult.error) {
        notify(`Trainer wurde eingetragen, aber der Zugangscode konnte nicht erstellt werden: ${getFriendlySupabaseMessage(inviteResult.error, inviteResult.error.message)}`, true);
        await refreshVisibleData({ context: "Trainer partial refresh", silent: true });
        return;
      }

      state.invites = [
        {
          id: `local-invite:${inviteCode}`,
          code: inviteCode,
          role: "trainer",
          active: true,
          used_at: null,
          created_at: new Date().toISOString(),
          invited_email: email,
          trainer_directory_id: trainerDirectoryId,
        },
        ...state.invites.filter((invite) => invite.code !== inviteCode),
      ].sort((left, right) => String(right.created_at || "").localeCompare(String(left.created_at || "")));
      markOptimisticVisibility("invites");
      state.acceptEmptyFetch.invites = false;
    }

    trainerDirectoryForm.reset();
    renderTrainerSelect();
    renderTrainerDirectory();
    persistOfflineCache();
    setActiveSection("#adminPanel");
    if (inviteCode) {
      showInviteOutput(inviteCode);
    }
    render();
    notify(inviteCode && email
      ? `Trainer eingetragen und Zugang vorbereitet für ${email}. Du kannst jetzt "E-Mail vorbereiten" nutzen.`
      : "Trainer wurde eingetragen.");

    await refreshVisibleData({ context: "Trainer refresh", silent: true });
  } catch (error) {
    console.error("Trainer creation failed", error);
    notify(`Trainer konnte nicht angelegt werden: ${error?.message || "Unerwarteter Fehler"}`, true);
  }
}

async function handleTrainerInviteRegenerate(entry) {
  if (!isAdmin() || !entry?.email) {
    return;
  }

  const inviteCode = generateInviteCode();
  const inviteResult = await state.supabase
    .from("invite_codes")
    .insert({
      code: inviteCode,
      role: "trainer",
      created_by: state.session.user.id,
      invited_email: String(entry.email).trim().toLowerCase(),
      trainer_directory_id: entry.id,
    });

  if (inviteResult.error) {
    notify(getFriendlySupabaseMessage(inviteResult.error, "Trainerzugang konnte nicht vorbereitet werden."), true);
    return;
  }

  await fetchSupportData();
  showInviteOutput(inviteCode);
  render();
  notify(`Neuer Trainerzugang für ${entry.email} wurde vorbereitet. Du kannst jetzt "E-Mail vorbereiten" nutzen.`);
}

async function handleCourseCreate(event) {
  event.preventDefault();

  try {
    if (!isAdmin()) {
      return;
    }

    const formData = new FormData(courseForm);
    const trainerSelection = parseTrainerSelection(formData.get("trainerId"));
    const payload = {
      name: String(formData.get("name")).trim(),
      location: String(formData.get("location")).trim(),
      weekday: normalizeWeekdayLabel(formData.get("weekday")),
      time: String(formData.get("time")).trim() || null,
      trainer_id: trainerSelection.trainerId,
      trainer_directory_id: trainerSelection.directoryId,
    };
    const isEditing = Boolean(state.editingCourseId);
    const query = isEditing
      ? state.supabase
        .from("courses")
        .update(payload)
        .eq("id", state.editingCourseId)
      : state.supabase
        .from("courses")
        .insert(payload);
    const { data, error } = await query
      .select("id, name, location, weekday, time, trainer_id, trainer_directory_id, special_date")
      .single();

    if (error) {
      notify(getFriendlySupabaseMessage(error, "Kurs konnte nicht gespeichert werden."), true);
      return;
    }

    state.courses = [
      {
        ...data,
        weekday: normalizeWeekdayLabel(data.weekday),
      },
      ...state.courses.filter((course) => course.id !== data.id),
    ].sort((left, right) => {
      const weekdayCompare = String(left.weekday || "").localeCompare(String(right.weekday || ""));
      if (weekdayCompare !== 0) {
        return weekdayCompare;
      }
      return String(left.time || "").localeCompare(String(right.time || ""));
    });
    markOptimisticVisibility("courses");
    state.acceptEmptyFetch.courses = false;
    state.selectedCourseId = data.id;
    resetCourseForm();
    renderCourseList();
    renderPlanning();
    renderParticipants();
    persistOfflineCache();
    setActiveSection("#courseListPanel");
    render();
    notify(isEditing ? "Kurs aktualisiert." : "Kurs gespeichert.");

    await refreshVisibleData({ includeCourses: true, context: "Course refresh", silent: true });
  } catch (error) {
    console.error("Course creation failed", error);
    notify(`Kurs konnte nicht gespeichert werden: ${error?.message || "Unerwarteter Fehler"}`, true);
  }
}


async function handleSeasonCreate(event) {
  event.preventDefault();

  if (!isAdmin()) {
    return;
  }

  const formData = new FormData(seasonForm);
  const trainingLocationId=String(formData.get('trainingLocationId')||'');
  const seasonId = normalizeOptionalId(formData.get("seasonId"));
  const name = String(formData.get("name")).trim();
  const startDate = String(formData.get("startDate")).trim();
  const status = String(formData.get("status")).trim() || "geplant";
  const seasonDatesInput = state.seasonDraftDates.join(", ");
  const explicitSeasonDates = parseSeasonDateEntries(seasonDatesInput);
  const endDate = calculateSeasonEndDate(startDate);
  const isEditing = Boolean(seasonId);

  if (!name || !startDate) {
    notify("Bitte Season-Name und Startdatum auswählen.", true);
    return;
  }

  if (seasonDatesInput && !explicitSeasonDates.length) {
    notify("Bitte gültige Season-Termine eingeben, z. B. 04.04.2026, 06.04.2026, 08.04.2026.", true);
    return;
  }

  const unmappedDates = getSeasonDatesWithoutMatchingCourse(explicitSeasonDates);
  if (unmappedDates.length) {
    notify(`Für diese Season-Termine fehlt noch ein passender Kurs: ${unmappedDates.map((date) => formatDateLabel(date)).join(", ")}.`, true);
    return;
  }

  if (isEditing) {
    const existingSessionIds = getSeasonSessions(seasonId).map((session) => session.id);
    const existingDates = getSeasonTrainingDates(seasonId);
    const desiredDates = explicitSeasonDates.length
      ? explicitSeasonDates
      : buildSeasonSessionPayload(startDate, endDate, seasonId, explicitSeasonDates).map((entry) => entry.session_date);
    const datesChanged = JSON.stringify(existingDates) !== JSON.stringify(desiredDates);
    const hasLinkedSessionData = existingSessionIds.some((sessionIdValue) => {
      return state.records.some((entry) => entry.session_id === sessionIdValue)
        || state.beatOutEntries.some((entry) => entry.session_id === sessionIdValue)
        || state.sessionOverrides.some((entry) => entry.source_session_id === sessionIdValue || entry.target_session_id === sessionIdValue);
    });

    if (datesChanged && hasLinkedSessionData) {
      notify("Die Termine dieser Season können nicht mehr geändert werden, weil dafür bereits Anwesenheiten, BEAT-OUTs oder Umbuchungen existieren.", true);
      return;
    }

    const updateResult = await state.supabase
      .from("seasons")
      .update({
        name,
        start_date: startDate,
        end_date: endDate,
        status,
      })
      .eq("id", seasonId);

    if (updateResult.error) {
      notify(getFriendlySupabaseMessage(updateResult.error, "Season konnte nicht aktualisiert werden."), true);
      return;
    }

    if (datesChanged && existingSessionIds.length) {
      const deleteResult = await state.supabase
        .from("attendance_sessions")
        .delete()
        .eq("season_id", seasonId);

      if (deleteResult.error) {
        notify(getFriendlySupabaseMessage(deleteResult.error, "Season-Termine konnten nicht aktualisiert werden."), true);
        return;
      }
    }

    const sessionPayload = buildSeasonSessionPayload(startDate, endDate, seasonId, explicitSeasonDates);
    if (datesChanged && sessionPayload.length) {
      const sessionResult = await state.supabase
        .from("attendance_sessions")
        .insert(sessionPayload);

      if (sessionResult.error && !String(sessionResult.error.message).toLowerCase().includes("duplicate")) {
        notify(getFriendlySupabaseMessage(sessionResult.error, "Season wurde aktualisiert, aber die Termine konnten nicht vollständig gespeichert werden."), true);
        return;
      }
    }

    try {await trainingManagement.assignSeason(seasonId,trainingLocationId);}catch(error){notify(error.message,true);}
    state.selectedSeasonId = seasonId;
    state.attendanceSeasonId = seasonId;
    resetSeasonForm();
    await fetchSupportData();
    render();
    notify(`Season "${name}" wurde aktualisiert.`);
    return;
  }

  const { data, error } = await state.supabase
    .from("seasons")
    .insert({
      name,
      start_date: startDate,
      end_date: endDate,
      status,
    })
    .select("id")
    .single();

  if (error) {
    notify(getFriendlySupabaseMessage(error, "Season konnte nicht angelegt werden."), true);
    return;
  }

  const sessionPayload = buildSeasonSessionPayload(startDate, endDate, data.id, explicitSeasonDates);
  if (sessionPayload.length) {
    const sessionResult = await state.supabase
      .from("attendance_sessions")
      .insert(sessionPayload);

    if (sessionResult.error && !String(sessionResult.error.message).toLowerCase().includes("duplicate")) {
      notify(getFriendlySupabaseMessage(sessionResult.error, "Season wurde angelegt, aber die Termine konnten nicht vollständig erzeugt werden."), true);
    }
  }

  try {await trainingManagement.assignSeason(data.id,trainingLocationId);}catch(error){notify(error.message,true);}
  state.selectedSeasonId = data.id;
  state.attendanceSeasonId = data.id;
  resetSeasonForm();
  await fetchSupportData();
  render();
  notify(`Season "${name}" wurde mit ${sessionPayload.length} Terminen angelegt.`);
}

async function handleSeasonBookingCreate(event) {
  event.preventDefault();
  if (state.bookingSaving || !isAdmin()) return;
  if (!validateBookingStep(state.bookingStep)) return;
  if (state.bookingStep < 2) {
    showBookingStep(state.bookingStep + 1);
    return;
  }
  state.bookingSaving = true;

  try {
    if (!isAdmin()) {
      return;
    }

    const formData = new FormData(seasonBookingForm);
    const bookingId = normalizeOptionalId(formData.get("bookingId"));
    const seasonId = normalizeOptionalId(formData.get("seasonId"));
    const fullName = String(formData.get("fullName")).trim();
    const phone = String(formData.get("phone")).trim();
    const packageType = String(formData.get("packageType")).trim();
    const startDate = normalizeOptionalId(formData.get("startDate"));
    const selectedDays = Array.from(seasonBookingForm.querySelectorAll('input[name="selectedDays"]'))
      .filter((input) => input.checked)
      .map((input) => normalizeWeekdayLabel(input.value));

    if (!seasonId) {
      notify("Bitte zuerst eine Season auswählen.", true);
      return;
    }

    if (!fullName) {
      notify("Bitte einen Teilnehmernamen eingeben.", true);
      return;
    }

    if (!packageType) {
      notify("Bitte ein Paket auswählen.", true);
      return;
    }

    const expectedDayCount = getExpectedDayCount(packageType);
    if (selectedDays.length !== expectedDayCount) {
      notify(`Bitte genau ${expectedDayCount} Trainingstag${expectedDayCount === 1 ? "" : "e"} auswählen.`, true);
      return;
    }

    const relevantCourses = resolveRelevantCoursesForDays(selectedDays);
    if (!relevantCourses.ok) {
      notify(relevantCourses.message, true);
      return;
    }

    setBookingFormBusy(true);
    let savedBookingId = bookingId;
    let optimisticBooking = null;

    if (bookingId) {
      const bookingUpdateResult = await state.supabase
        .from("season_bookings")
        .update({
          season_id: seasonId,
          full_name: fullName,
          phone: phone || null,
          package_type: packageType,
          selected_days: selectedDays,
          start_date: startDate,
        })
        .eq("id", bookingId);

      if (bookingUpdateResult.error) {
        notify(getFriendlySupabaseMessage(bookingUpdateResult.error, "Buchung konnte nicht gespeichert werden."), true);
        return;
      }

      optimisticBooking = {
        ...(state.seasonBookings.find((entry) => entry.id === bookingId) || {}),
        id: bookingId,
        season_id: seasonId,
        full_name: fullName,
        phone: phone || null,
        package_type: packageType,
        counts_for_level_up: state.seasonBookings.find((entry) => entry.id === bookingId)?.counts_for_level_up !== false,
        selected_days: selectedDays,
        start_date: startDate,
        created_at: state.seasonBookings.find((entry) => entry.id === bookingId)?.created_at || new Date().toISOString(),
      };
    } else {
      const bookingInsertResult = await state.supabase
        .from("season_bookings")
        .insert({
          season_id: seasonId,
          full_name: fullName,
          phone: phone || null,
          package_type: packageType,
          contact_status: "offen",
          free_seasons_redeemed: 0,
          counts_for_level_up: true,
          selected_days: selectedDays,
          start_date: startDate,
        })
        .select("id, season_id, full_name, phone, package_type, contact_status, free_seasons_redeemed, counts_for_level_up, selected_days, start_date, created_at")
        .single();

      if (bookingInsertResult.error) {
        notify(getFriendlySupabaseMessage(bookingInsertResult.error, "Buchung konnte nicht gespeichert werden."), true);
        return;
      }

      savedBookingId = bookingInsertResult.data.id;
      optimisticBooking = bookingInsertResult.data;
    }

    const participantSyncResult = await syncSeasonBookingParticipants({
      bookingId: savedBookingId,
      seasonId,
      fullName,
      phone,
      selectedDays,
      startDate,
      relevantCourses: relevantCourses.data,
    });

    if (!participantSyncResult.ok) {
      seasonBookingForm.elements.bookingId.value = savedBookingId;
      state.editingBookingId = savedBookingId;
      notify(participantSyncResult.message, true);
      await refreshVisibleData({ context: "Booking participant sync refresh", silent: true });
      return;
    }

    state.selectedSeasonId = seasonId;
    if (optimisticBooking) {
      state.seasonBookings = [
        optimisticBooking,
        ...state.seasonBookings.filter((entry) => entry.id !== savedBookingId),
      ].sort((left, right) => String(right.created_at || "").localeCompare(String(left.created_at || "")));
      markOptimisticVisibility("seasonBookings", 60000);
      state.acceptEmptyFetch.seasonBookings = false;
    }
    resetBookingForm();
    persistOfflineCache();
    render();
    await refreshVisibleData({ context: "Booking refresh", silent: true });
    notify(bookingId
      ? `${fullName} wurde in der Buchung aktualisiert.`
      : `${fullName} wurde für ${packageType} eingebucht.`);
  } catch (error) {
    console.error("Season booking save failed", error);
    notify(`Buchung konnte nicht gespeichert werden: ${error?.message || "Unerwarteter Fehler"}`, true);
  } finally {
    state.bookingSaving = false;
    setBookingFormBusy(false);
  }
}

function readBookingDraft() {
  const fields = seasonBookingForm.elements;
  return {
    fullName: fields.fullName.value.trim(), phone: fields.phone.value.trim(),
    seasonId: bookingSeasonSelect.value, packageType: bookingPackageSelect.value,
    startDate: fields.startDate.value,
    selectedDays: Array.from(seasonBookingForm.querySelectorAll('[name="selectedDays"]')).filter(input => input.checked).map(input => input.value),
  };
}

function getBookingDraftError(draft, step, seasons) {
  if (!draft.fullName) return { step: 0, field: 'fullName', message: 'Bitte gib den Vor- und Nachnamen ein.' };
  if (step === 0) return null;
  const season = seasons.find(entry => entry.id === draft.seasonId);
  if (!season) return { step: 1, field: 'seasonId', message: 'Bitte wähle eine Season aus. Falls keine vorhanden ist, lege zuerst eine unter Seasons an.' };
  const expected = getExpectedDayCount(draft.packageType);
  if (!['1x TRAIN', '2x BEAT', '3x REPEAT'].includes(draft.packageType) || draft.selectedDays.length !== expected) {
    return { step: 1, field: 'selectedDays', message: `Bitte wähle für ${draft.packageType} genau ${expected} Trainingstag${expected === 1 ? '' : 'e'} aus.` };
  }
  if (draft.startDate && season.end_date && draft.startDate > season.end_date) {
    return { step: 1, field: 'startDate', message: 'Der Start darf nicht nach dem Ende der Season liegen.' };
  }
  return null;
}

function clearBookingErrors() {
  seasonBookingForm.querySelectorAll('.booking-field-error').forEach(element => { element.textContent = ''; });
  seasonBookingForm.querySelectorAll('[aria-invalid]').forEach(element => element.removeAttribute('aria-invalid'));
}

function validateBookingStep(step) {
  clearBookingErrors();
  const draft = readBookingDraft();
  let error = getBookingDraftError(draft, step, state.seasons);
  if (!error && step > 0) {
    const courses = resolveRelevantCoursesForDays(draft.selectedDays);
    if (!courses.ok) error = { step: 1, field: 'selectedDays', message: courses.message };
  }
  if (!error) return true;
  showBookingStep(error.step, false);
  const errorIds = { fullName: 'bookingNameError', seasonId: 'bookingSeasonError', selectedDays: 'bookingDaysError', startDate: 'bookingStartError' };
  document.getElementById(errorIds[error.field]).textContent = error.message;
  document.querySelector('#bookingStepError').textContent = 'Bitte prüfe die markierte Eingabe.';
  const field = seasonBookingForm.querySelector(`[name="${error.field}"]`);
  field?.setAttribute('aria-invalid', 'true');
  if (error.field === 'selectedDays') seasonBookingForm.querySelector('.weekday-picker').focus();
  else field?.focus();
  return false;
}

function updateBookingDaysHint() {
  const expected = getExpectedDayCount(bookingPackageSelect.value);
  const count = readBookingDraft().selectedDays.length;
  document.querySelector('#bookingDaysHint').textContent = bookingPackageSelect.value === '3x REPEAT'
    ? 'Alle drei Trainingstage sind für REPEAT ausgewählt.'
    : `${count} von ${expected} Trainingstag${expected === 1 ? '' : 'en'} ausgewählt.`;
}

function showBookingStep(step, focus = true) {
  state.bookingStep = step;
  document.querySelector('#bookingFormTitle').textContent = state.editingBookingId ? 'Buchung bearbeiten' : 'Neue Buchung';
  seasonBookingForm.querySelectorAll('[data-booking-step]').forEach(section => section.classList.toggle('hidden', Number(section.dataset.bookingStep) !== step));
  seasonBookingForm.querySelectorAll('.booking-steps li').forEach((item, index) => {
    if (index === step) item.setAttribute('aria-current', 'step');
    else item.removeAttribute('aria-current');
  });
  document.querySelector('#bookingBackBtn').classList.toggle('hidden', step === 0);
  saveBookingBtn.textContent = step === 0 ? 'Weiter zu Paket & Terminen' : step === 1 ? 'Buchung prüfen' : state.editingBookingId ? 'Änderungen speichern' : 'Buchung speichern';
  updateBookingDaysHint();
  if (step === 2) {
    const draft = readBookingDraft();
    const season = state.seasons.find(entry => entry.id === draft.seasonId);
    const rows = [['Person', draft.fullName], ['Telefon', draft.phone || 'Nicht angegeben'], ['Season', season?.name || 'Keine Season'], ['Paket', draft.packageType], ['Trainingstage', draft.selectedDays.join(', ')], ['Start', draft.startDate ? formatDateLabel(draft.startDate) : season?.start_date ? `Ab Season-Beginn (${formatDateLabel(season.start_date)})` : 'Ab Season-Beginn']];
    document.querySelector('#bookingReview').innerHTML = `<dl>${rows.map(([label, value]) => `<div><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(value)}</dd></div>`).join('')}</dl>`;
  }
  if (focus) seasonBookingForm.querySelector(`[data-booking-step="${step}"] h4`)?.focus();
}

function setBookingFormBusy(busy) {
  seasonBookingForm.setAttribute('aria-busy', String(busy));
  saveBookingBtn.setAttribute('aria-busy', String(busy));
  seasonBookingForm.querySelectorAll('input, select, button, textarea').forEach(control => {
    if (busy) { control.dataset.bookingWasDisabled = String(control.disabled); control.disabled = true; }
    else if ('bookingWasDisabled' in control.dataset) { control.disabled = control.dataset.bookingWasDisabled === 'true'; delete control.dataset.bookingWasDisabled; }
  });
  if (busy) saveBookingBtn.textContent = 'Wird gespeichert …';
  else { syncBookingDayInputs(); showBookingStep(state.bookingStep, false); }
}

function renderBookingContacts() {
  const select = document.querySelector('#bookingContactSelect');
  const previous = select.value;
  const contacts = new Map();
  [...state.seasonBookings, ...state.participants].forEach(person => {
    if (!person.full_name) return;
    const pair = [person.full_name, person.phone || ''];
    contacts.set(JSON.stringify(pair), pair);
  });
  select.replaceChildren(new Option('Neue Person / manuell eingeben', ''));
  [...contacts].sort((a, b) => a[1][0].localeCompare(b[1][0], 'de')).forEach(([value, [name, phone]]) => {
    select.add(new Option(phone ? `${name} · ${phone}` : name, value));
  });
  if (contacts.has(previous)) select.value = previous;
}

async function handleCourseDelete() {
  try {
    if (!isAdmin()) {
      return;
    }

    const course = getSelectedCourse();
    if (!course) {
      notify("Bitte zuerst einen Kurs auswählen.", true);
      return;
    }

    if (state.isOffline) {
      notify("Kurse können nur online gelöscht werden.", true);
      return;
    }

    const confirmed = window.confirm(`Soll der Kurs "${course.name}" wirklich gelöscht werden? Teilnehmer, Termine und Anwesenheiten dieses Kurses gehen dabei verloren.`);
    if (!confirmed) {
      return;
    }

    const linkedParticipantIds = state.participants
      .filter((participant) => participant.course_id === course.id)
      .map((participant) => participant.id);
    const linkedSessionIds = state.sessions
      .filter((session) => session.course_id === course.id)
      .map((session) => session.id);

    if (linkedSessionIds.length) {
      const beatOutDeleteResult = await state.supabase
        .from("beat_out_entries")
        .delete()
        .in("session_id", linkedSessionIds);

      if (beatOutDeleteResult.error) {
        notify(getFriendlySupabaseMessage(beatOutDeleteResult.error, "BEAT-OUTs des Kurses konnten nicht gelöscht werden."), true);
        return;
      }
    }

    const deleteResult = await state.supabase
      .from("courses")
      .delete()
      .eq("id", course.id);

    if (deleteResult.error) {
      notify(getFriendlySupabaseMessage(deleteResult.error, "Kurs konnte nicht gelöscht werden."), true);
      return;
    }

    state.courses = state.courses.filter((entry) => entry.id !== course.id);
    state.participants = state.participants.filter((participant) => participant.course_id !== course.id);
    state.sessions = state.sessions.filter((session) => session.course_id !== course.id);
    state.records = state.records.filter((record) => !linkedParticipantIds.includes(record.participant_id) && !linkedSessionIds.includes(record.session_id));
    state.trialRequests = state.trialRequests.filter((trial) => trial.course_id !== course.id);
    state.dropInBookings = state.dropInBookings.filter((entry) => entry.course_id !== course.id);
    state.beatOutEntries = state.beatOutEntries.filter((entry) => !linkedSessionIds.includes(entry.session_id) && !linkedParticipantIds.includes(entry.participant_id));
    if (state.selectedCourseId === course.id) {
      state.selectedCourseId = state.courses[0]?.id || null;
    }
    renderCourseList();
    renderPlanning();
    renderParticipants();
    persistOfflineCache();
    render();

    clearOptimisticVisibility("courses");
    clearOptimisticVisibility("participants");
    state.acceptEmptyFetch.courses = true;
    state.acceptEmptyFetch.participants = true;
    await refreshVisibleData({ includeCourses: true, context: "Course delete refresh", silent: true });
    notify(`Kurs "${course.name}" wurde gelöscht.`);
  } catch (error) {
    console.error("Course delete failed", error);
    notify(`Kurs konnte nicht gelöscht werden: ${error?.message || "Unerwarteter Fehler"}`, true);
  }
}

async function handleSeasonDuplicate(sourceSeason, carryOverBookings = false) {
  if (!isAdmin() || !sourceSeason) {
    return null;
  }

  const nextStartDate = getNextSeasonStartDate(sourceSeason.end_date);
  const nextEndDate = calculateSeasonEndDate(nextStartDate);
  const duplicateName = `${sourceSeason.name} Folge`;

  const seasonResult = await state.supabase
    .from("seasons")
    .insert({
      name: duplicateName,
      start_date: nextStartDate,
      end_date: nextEndDate,
      status: "geplant",
    })
    .select("id")
    .single();

  if (seasonResult.error) {
    notify(getFriendlySupabaseMessage(seasonResult.error, "Season konnte nicht dupliziert werden."), true);
    return null;
  }

  const newSeasonId = seasonResult.data.id;
  const sourceSeasonDates = getSeasonTrainingDates(sourceSeason.id);
  const shiftedSeasonDates = sourceSeasonDates.map((date) => addDaysToDate(date, 28));
  const sessionPayload = buildSeasonSessionPayload(nextStartDate, nextEndDate, newSeasonId, shiftedSeasonDates);
  if (sessionPayload.length) {
    const sessionResult = await state.supabase
      .from("attendance_sessions")
      .insert(sessionPayload);

    if (sessionResult.error && !String(sessionResult.error.message).toLowerCase().includes("duplicate")) {
      notify(getFriendlySupabaseMessage(sessionResult.error, "Season wurde dupliziert, aber die Termine konnten nicht vollständig erzeugt werden."), true);
    }
  }

  if (carryOverBookings) {
    const sourceBookings = state.seasonBookings.filter((booking) => booking.season_id === sourceSeason.id);
    for (const booking of sourceBookings) {
      const bookingInsertResult = await state.supabase
        .from("season_bookings")
        .insert({
          season_id: newSeasonId,
          full_name: booking.full_name,
          phone: booking.phone || null,
          package_type: booking.package_type,
          counts_for_level_up: booking.counts_for_level_up !== false,
          selected_days: booking.selected_days,
          start_date: null,
        })
        .select("id")
        .single();

      if (bookingInsertResult.error) {
        notify(getFriendlySupabaseMessage(bookingInsertResult.error, `Season wurde dupliziert, aber ${booking.full_name} konnte nicht übernommen werden.`), true);
        continue;
      }

      const relevantCourses = resolveRelevantCoursesForDays(booking.selected_days);
      if (!relevantCourses.ok) {
        notify(relevantCourses.message, true);
        continue;
      }

      const participantSyncResult = await syncSeasonBookingParticipants({
        bookingId: bookingInsertResult.data.id,
        seasonId: newSeasonId,
        fullName: booking.full_name,
        phone: booking.phone || "",
        selectedDays: booking.selected_days,
        startDate: booking.start_date || null,
        relevantCourses: relevantCourses.data,
      });

      if (!participantSyncResult.ok) {
        notify(participantSyncResult.message, true);
      }
    }
  }

  state.selectedSeasonId = newSeasonId;
  await fetchSupportData();
  render();
  notify(carryOverBookings
    ? `Season "${duplicateName}" wurde inklusive Teilnehmern angelegt.`
    : `Season "${duplicateName}" wurde dupliziert.`);

  return newSeasonId;
}

async function handleSeasonStatusUpdate(season, status) {
  if (!isAdmin() || !season) {
    return;
  }

  const labels = {
    aktiv: "aktivieren",
    abgeschlossen: "abschließen",
    geplant: "zur Planung zurücksetzen",
  };

  const confirmed = window.confirm(`Soll die Season "${season.name}" wirklich auf "${status}" gesetzt werden?`);
  if (!confirmed) {
    return;
  }

  const { error } = await state.supabase
    .from("seasons")
    .update({ status })
    .eq("id", season.id);

  if (error) {
    notify(getFriendlySupabaseMessage(error, `Season konnte nicht ${labels[status] || "aktualisiert"} werden.`), true);
    return;
  }

  await fetchSupportData();
  render();
  notify(`Season "${season.name}" ist jetzt ${status}.`);
}

async function handleSeasonArchive(season) {
  await handleSeasonStatusUpdate(season, "abgeschlossen");
}

async function handleSeasonDelete(season) {
  if (!isAdmin() || !season) {
    return;
  }

  const confirmed = window.confirm(`Soll die Season "${season.name}" wirklich komplett gelöscht werden? Alle Buchungen, verknüpften Teilnehmer und Season-Termine werden dabei entfernt.`);
  if (!confirmed) {
    return;
  }

  const bookingIds = state.seasonBookings
    .filter((booking) => booking.season_id === season.id)
    .map((booking) => booking.id);
  const participantIds = state.participants
    .filter((participant) => participant.season_id === season.id)
    .map((participant) => participant.id);
  const sessionIds = getSeasonSessions(season.id).map((session) => session.id);

  if (sessionIds.length) {
    const sessionDeleteResult = await state.supabase
      .from("attendance_sessions")
      .delete()
      .in("id", sessionIds);

    if (sessionDeleteResult.error) {
      notify(getFriendlySupabaseMessage(sessionDeleteResult.error, "Season-Termine konnten nicht gelöscht werden."), true);
      return;
    }
  }

  const seasonDeleteResult = await state.supabase
    .from("seasons")
    .delete()
    .eq("id", season.id);

  if (seasonDeleteResult.error) {
    notify(getFriendlySupabaseMessage(seasonDeleteResult.error, "Season konnte nicht gelöscht werden."), true);
    return;
  }

  state.seasons = state.seasons.filter((entry) => entry.id !== season.id);
  state.seasonBookings = state.seasonBookings.filter((entry) => entry.season_id !== season.id);
  state.participants = state.participants.filter((entry) => entry.season_id !== season.id);
  state.sessions = state.sessions.filter((entry) => !sessionIds.includes(entry.id) && entry.season_id !== season.id);
  state.records = state.records.filter((entry) => !sessionIds.includes(entry.session_id) && !participantIds.includes(entry.participant_id));
  state.beatOutEntries = state.beatOutEntries.filter((entry) => !sessionIds.includes(entry.session_id) && !participantIds.includes(entry.participant_id) && !bookingIds.includes(entry.season_booking_id));
  state.sessionOverrides = state.sessionOverrides.filter((entry) => !sessionIds.includes(entry.source_session_id) && !sessionIds.includes(entry.target_session_id) && !participantIds.includes(entry.participant_id) && !bookingIds.includes(entry.season_booking_id));

  if (state.selectedSeasonId === season.id) {
    state.selectedSeasonId = null;
  }
  if (state.attendanceSeasonId === season.id) {
    state.attendanceSeasonId = null;
  }

  clearOptimisticVisibility("seasonBookings");
  clearOptimisticVisibility("participants");
  clearOptimisticVisibility("records");
  clearOptimisticVisibility("beatOutEntries");
  state.acceptEmptyFetch.seasonBookings = true;
  state.acceptEmptyFetch.participants = true;
  state.acceptEmptyFetch.records = true;
  state.acceptEmptyFetch.beatOutEntries = true;

  render();
  notify(`Season "${season.name}" wurde gelöscht.`);
  await refreshVisibleData({ context: "Season delete refresh", silent: true });
}

async function ensureFollowUpSeason(sourceSeason) {
  const existing = getNextSeasonForRenewal(sourceSeason);
  if (existing) {
    return existing;
  }

  const newSeasonId = await handleSeasonDuplicate(sourceSeason, false);
  if (!newSeasonId) {
    return null;
  }

  await fetchSupportData();
  return state.seasons.find((entry) => entry.id === newSeasonId) || null;
}

async function cloneBookingIntoSeason(booking, targetSeason) {
  if (!booking || !targetSeason) {
    return { ok: false, message: "Ziel-Season fehlt." };
  }

  const duplicate = state.seasonBookings.find((entry) => {
    return entry.season_id === targetSeason.id
      && entry.full_name === booking.full_name
      && entry.package_type === booking.package_type
      && JSON.stringify(entry.selected_days || []) === JSON.stringify(booking.selected_days || []);
  });

  if (duplicate) {
    return { ok: false, message: `${booking.full_name} ist in ${targetSeason.name} bereits vorhanden.` };
  }

  const bookingInsertResult = await state.supabase
    .from("season_bookings")
    .insert({
      season_id: targetSeason.id,
      full_name: booking.full_name,
      phone: booking.phone || null,
      package_type: booking.package_type,
      contact_status: "zugesagt",
      free_seasons_redeemed: 0,
      counts_for_level_up: booking.counts_for_level_up !== false,
      selected_days: booking.selected_days,
      start_date: targetSeason.start_date || null,
    })
    .select("id")
    .single();

  if (bookingInsertResult.error) {
    return {
      ok: false,
      message: getFriendlySupabaseMessage(bookingInsertResult.error, `${booking.full_name} konnte nicht in die Folge-Season übernommen werden.`),
    };
  }

  const relevantCourses = resolveRelevantCoursesForDays(booking.selected_days);
  if (!relevantCourses.ok) {
    return { ok: false, message: relevantCourses.message };
  }

  const participantSyncResult = await syncSeasonBookingParticipants({
    bookingId: bookingInsertResult.data.id,
    seasonId: targetSeason.id,
    fullName: booking.full_name,
    phone: booking.phone || "",
    selectedDays: booking.selected_days,
    startDate: targetSeason.start_date || null,
    relevantCourses: relevantCourses.data,
  });

  if (!participantSyncResult.ok) {
    return { ok: false, message: participantSyncResult.message };
  }

  return { ok: true };
}

function getCarryOverSourceSeason(targetSeason) {
  if (!targetSeason) {
    return null;
  }

  const otherSeasons = state.seasons.filter((season) => season.id !== targetSeason.id);
  const activeSource = otherSeasons.find((season) => season.status === "aktiv");
  if (activeSource) {
    return activeSource;
  }

  const targetStart = new Date(`${targetSeason.start_date}T00:00:00`).getTime();
  const previousSeason = otherSeasons
    .filter((season) => new Date(`${season.start_date}T00:00:00`).getTime() <= targetStart)
    .sort((left, right) => new Date(`${right.start_date}T00:00:00`).getTime() - new Date(`${left.start_date}T00:00:00`).getTime())[0];

  return previousSeason || otherSeasons[0] || null;
}

async function handleSeasonCarryOverIntoExisting(targetSeason) {
  if (!isAdmin() || !targetSeason) {
    return;
  }

  const sourceSeason = getCarryOverSourceSeason(targetSeason);
  if (!sourceSeason) {
    notify("Es gibt noch keine andere Season, aus der Teilnehmer übernommen werden können.", true);
    return;
  }

  if (sourceSeason.id === targetSeason.id) {
    notify("Bitte wähle eine andere Ziel-Season für die Übernahme.", true);
    return;
  }

  const sourceBookings = state.seasonBookings.filter((booking) => booking.season_id === sourceSeason.id);
  if (!sourceBookings.length) {
    notify(`In ${sourceSeason.name} gibt es keine Teilnehmer zum Übernehmen.`, true);
    return;
  }

  const confirmed = window.confirm(`Sollen die Teilnehmer aus "${sourceSeason.name}" in "${targetSeason.name}" übernommen werden? Bereits vorhandene Buchungen in der Ziel-Season bleiben erhalten.`);
  if (!confirmed) {
    return;
  }

  let copiedCount = 0;
  let duplicateCount = 0;
  let failedCount = 0;

  for (const booking of sourceBookings) {
    const result = await cloneBookingIntoSeason(booking, targetSeason);
    if (result.ok) {
      copiedCount += 1;
      continue;
    }

    if (String(result.message || "").includes("bereits vorhanden")) {
      duplicateCount += 1;
    } else {
      failedCount += 1;
    }
  }

  state.selectedSeasonId = targetSeason.id;
  await fetchSupportData();
  persistOfflineCache();
  render();

  if (!copiedCount && duplicateCount && !failedCount) {
    notify(`In ${targetSeason.name} waren bereits alle passenden Teilnehmer aus ${sourceSeason.name} vorhanden.`);
    return;
  }

  if (!copiedCount && failedCount) {
    notify(`Teilnehmer aus ${sourceSeason.name} konnten nicht in ${targetSeason.name} übernommen werden.`, true);
    return;
  }

  const summary = [`${copiedCount} Teilnehmer aus ${sourceSeason.name} nach ${targetSeason.name} übernommen.`];
  if (duplicateCount) {
    summary.push(`${duplicateCount} bereits vorhanden`);
  }
  if (failedCount) {
    summary.push(`${failedCount} nicht übernommen`);
  }
  notify(summary.join(" "));
}

async function handleCarryOverBookingToNextSeasonLegacy(booking, sourceSeason) {
  if (!isAdmin() || !booking || !sourceSeason) {
    return;
  }

  const targetSeason = await ensureFollowUpSeason(sourceSeason);
  if (!targetSeason) {
    return;
  }

  const result = await cloneBookingIntoSeason(booking, targetSeason);
  if (!result.ok) {
    notify(result.message, true);
    return;
  }

  if (booking.contact_status !== "zugesagt") {
    await updateBookingContactStatus(booking, "zugesagt", { silent: true });
  }

  state.selectedSeasonId = targetSeason.id;
  await fetchSupportData();
  persistOfflineCache();
  render();
  notify(`${booking.full_name} wurde in ${targetSeason.name} übernommen.`);
}

async function handleBookingDelete(booking) {
  if (!isAdmin() || !booking) {
    return;
  }

  const confirmed = window.confirm(`Soll die Buchung von "${booking.full_name}" wirklich gelöscht werden? Alle zugehörigen Season-Teilnehmer werden dabei entfernt.`);
  if (!confirmed) {
    return;
  }

  const linkedParticipants = state.participants.filter((participant) => participant.season_booking_id === booking.id);
  const linkedParticipantIds = linkedParticipants.map((participant) => participant.id);

  if (linkedParticipantIds.length) {
    const beatOutDeleteResult = await state.supabase
      .from("beat_out_entries")
      .delete()
      .eq("season_booking_id", booking.id);

    if (beatOutDeleteResult.error) {
      notify(getFriendlySupabaseMessage(beatOutDeleteResult.error, "BEAT-OUTs der Buchung konnten nicht gelöscht werden."), true);
      return;
    }
  }

  const participantDeleteResult = await state.supabase
    .from("participants")
    .delete()
    .eq("season_booking_id", booking.id);

  if (participantDeleteResult.error) {
    notify(getFriendlySupabaseMessage(participantDeleteResult.error, "Season-Teilnehmer konnten nicht gelöscht werden."), true);
    return;
  }

  const bookingDeleteResult = await state.supabase
    .from("season_bookings")
    .delete()
    .eq("id", booking.id);

  if (bookingDeleteResult.error) {
    notify(getFriendlySupabaseMessage(bookingDeleteResult.error, "Buchung konnte nicht gelöscht werden."), true);
    return;
  }

  if (state.editingBookingId === booking.id) {
    resetBookingForm();
  }

  if (linkedParticipantIds.length) {
    state.participants = state.participants.filter((participant) => !linkedParticipantIds.includes(participant.id));
    state.records = state.records.filter((record) => !linkedParticipantIds.includes(record.participant_id));
    state.beatOutEntries = state.beatOutEntries.filter((entry) => !linkedParticipantIds.includes(entry.participant_id) && entry.season_booking_id !== booking.id);
  }
  state.seasonBookings = state.seasonBookings.filter((entry) => entry.id !== booking.id);
  clearOptimisticVisibility("seasonBookings");
  clearOptimisticVisibility("participants");
  clearOptimisticVisibility("records");
  clearOptimisticVisibility("beatOutEntries");
  state.acceptEmptyFetch.seasonBookings = true;
  state.acceptEmptyFetch.participants = true;
  state.acceptEmptyFetch.records = true;
  state.acceptEmptyFetch.beatOutEntries = true;
  persistOfflineCache();
  render();

  await fetchSupportData();
  persistOfflineCache();
  render();
  notify(`Buchung von ${booking.full_name} wurde gelöscht.`);
}

async function handleTrainerDirectoryDelete(entry) {
  try {
    if (!isAdmin() || !entry || entry.linked_user_id) {
      return;
    }

    if (state.isOffline) {
      notify("Trainer können nur online gelöscht werden.", true);
      return;
    }

    const confirmed = window.confirm(`Soll der Trainer "${entry.full_name}" wirklich gelöscht werden? Kurszuweisungen dieses manuellen Eintrags werden dabei entfernt.`);
    if (!confirmed) {
      return;
    }

    const courseUnassignResult = await state.supabase
      .from("courses")
      .update({ trainer_directory_id: null })
      .eq("trainer_directory_id", entry.id);

    if (courseUnassignResult.error) {
      notify(getFriendlySupabaseMessage(courseUnassignResult.error, "Trainer konnte nicht aus den Kursen gelöst werden."), true);
      return;
    }

    const inviteDeleteResult = await state.supabase
      .from("invite_codes")
      .delete()
      .eq("trainer_directory_id", entry.id);

    if (inviteDeleteResult.error) {
      notify(getFriendlySupabaseMessage(inviteDeleteResult.error, "Trainer-Einladungen konnten nicht gelöscht werden."), true);
      return;
    }

    const deleteResult = await state.supabase
      .from("trainer_directory")
      .delete()
      .eq("id", entry.id);

    if (deleteResult.error) {
      notify(getFriendlySupabaseMessage(deleteResult.error, "Trainer konnte nicht gelöscht werden."), true);
      return;
    }

    state.courses = state.courses.map((course) => {
      if (course.trainer_directory_id !== entry.id) {
        return course;
      }

      return {
        ...course,
        trainer_directory_id: null,
      };
    });
    state.trainerDirectory = state.trainerDirectory.filter((trainer) => trainer.id !== entry.id);
    state.invites = state.invites.filter((invite) => invite.trainer_directory_id !== entry.id);
    renderTrainerSelect();
    renderTrainerDirectory();
    renderCourseList();
    persistOfflineCache();
    render();

    clearOptimisticVisibility("trainerDirectory");
    clearOptimisticVisibility("invites");
    clearOptimisticVisibility("courses");
    state.acceptEmptyFetch.trainerDirectory = true;
    state.acceptEmptyFetch.invites = true;
    state.acceptEmptyFetch.courses = true;
    await refreshVisibleData({ includeCourses: true, context: "Trainer delete refresh", silent: true });
    notify(`Trainer "${entry.full_name}" wurde gelöscht.`);
  } catch (error) {
    console.error("Trainer delete failed", error);
    notify(`Trainer konnte nicht gelöscht werden: ${error?.message || "Unerwarteter Fehler"}`, true);
  }
}

async function updateBookingContactStatus(booking, nextStatus = null, { silent = false } = {}) {
  if (!isAdmin() || !booking) {
    return;
  }

  const resolvedStatus = nextStatus || getNextContactStatus(booking.contact_status);
  const updateResult = await state.supabase
    .from("season_bookings")
    .update({ contact_status: resolvedStatus })
    .eq("id", booking.id);

  if (updateResult.error) {
    if (!silent) {
      notify(getFriendlySupabaseMessage(updateResult.error, "Kontaktstatus konnte nicht aktualisiert werden."), true);
    }
    return;
  }

  state.seasonBookings = state.seasonBookings.map((entry) => {
    return entry.id === booking.id
      ? { ...entry, contact_status: resolvedStatus }
      : entry;
  });

  if (!silent) {
    render();
    notify(`Kontaktstatus für ${booking.full_name}: ${resolvedStatus}.`);
  }
}

async function redeemFreeSeasonForBooking(booking) {
  if (!isAdmin() || !booking) {
    return;
  }

  const rewardStatus = getFreeSeasonRewardStatus(booking);
  if (rewardStatus.availableRewards <= 0) {
    notify("Für diese Buchung ist aktuell keine Gratis-Season verfügbar.", true);
    return;
  }

  const nextRedeemedCount = rewardStatus.redeemedRewards + 1;
  const updateResult = await state.supabase
    .from("season_bookings")
    .update({ free_seasons_redeemed: nextRedeemedCount })
    .eq("id", booking.id);

  if (updateResult.error) {
    notify(getFriendlySupabaseMessage(updateResult.error, "Gratis-Season konnte nicht eingelöst werden."), true);
    return;
  }

  state.seasonBookings = state.seasonBookings.map((entry) => {
    return entry.id === booking.id
      ? { ...entry, free_seasons_redeemed: nextRedeemedCount }
      : entry;
  });
  render();
  notify(`Gratis-Season für ${booking.full_name} wurde eingelöst.`);
}

async function handleParticipantCreate(event) {
  event.preventDefault();

  try {
    const course = getSelectedCourse();
    if (!course || !canEditCourse(course)) {
      return;
    }

      const formData = new FormData(participantForm);
      const fullName = String(formData.get("fullName")).trim();
      const phone = String(formData.get("phone")).trim();
      if (!fullName) {
        notify("Bitte einen Teilnehmernamen eingeben.", true);
        return;
      }
      const session = getSessionForCourseAndDate(course.id, getEffectiveAttendanceDate());
      const preferredSeasonId = session?.season_id || state.attendanceSeasonId || getDefaultSeasonId();
      const selectedDay = normalizeWeekdayLabel(course.weekday);

      if (!isAdmin()) {
        const participantInsertResult = await state.supabase
          .from("participants")
          .insert({
            course_id: course.id,
            full_name: fullName,
            phone: phone || null,
            season_id: preferredSeasonId || null,
            season_booking_id: null,
          })
          .select("id, course_id, full_name, phone, created_at, season_id, season_booking_id")
          .single();

        if (participantInsertResult.error) {
          notify(getFriendlySupabaseMessage(participantInsertResult.error, "Teilnehmer konnte nicht angelegt werden."), true);
          return;
        }

        state.participants = [
          participantInsertResult.data,
          ...state.participants.filter((entry) => entry.id !== participantInsertResult.data.id),
        ].sort((left, right) => String(left.full_name || "").localeCompare(String(right.full_name || "")));
        markOptimisticVisibility("participants", 60000);
        state.acceptEmptyFetch.participants = false;

        const refreshOk = await refreshVisibleData({ context: "Trainer participant refresh", silent: false });
        const participantPersisted = state.participants.some((entry) => entry.id === participantInsertResult.data.id);
        if (!refreshOk || !participantPersisted) {
          notify("Teilnehmer konnte nicht dauerhaft in Supabase bestätigt werden. Bitte Kursliste prüfen.", true);
          return;
        }

        participantForm.reset();
        persistOfflineCache();
        render();
        notify("Teilnehmer wurde als optionaler Kursteilnehmer angelegt.");
        return;
      }

      if (!preferredSeasonId) {
        notify("Bitte zuerst eine Season anlegen, damit Teilnehmer sauber als TRAIN, BEAT oder REPEAT gebucht werden können.", true);
        state.activeSection = "#seasonPanel";
        render();
        return;
      }

      const bookingInsertResult = await state.supabase
        .from("season_bookings")
        .insert({
          full_name: fullName,
          phone: phone || null,
          season_id: preferredSeasonId,
          package_type: "1x TRAIN",
          contact_status: "offen",
          free_seasons_redeemed: 0,
          counts_for_level_up: true,
          selected_days: [selectedDay],
          start_date: session?.session_date || null,
        })
        .select("id, season_id, full_name, phone, package_type, contact_status, free_seasons_redeemed, counts_for_level_up, selected_days, start_date, created_at")
        .single();

      if (bookingInsertResult.error) {
        notify(getFriendlySupabaseMessage(bookingInsertResult.error, "Teilnehmer konnte nicht als Buchung angelegt werden."), true);
        return;
      }

      const optimisticBooking = bookingInsertResult.data;
      state.seasonBookings = [
        optimisticBooking,
        ...state.seasonBookings.filter((entry) => entry.id !== optimisticBooking.id),
      ].sort((left, right) => String(right.created_at || "").localeCompare(String(left.created_at || "")));
      markOptimisticVisibility("seasonBookings", 60000);
      state.acceptEmptyFetch.seasonBookings = false;

      const participantSyncResult = await syncSeasonBookingParticipants({
        bookingId: optimisticBooking.id,
        seasonId: preferredSeasonId,
        fullName,
        phone,
        selectedDays: [selectedDay],
        startDate: optimisticBooking.start_date,
        relevantCourses: [{ weekday: selectedDay, course }],
      });

      if (!participantSyncResult.ok) {
        notify(participantSyncResult.message, true);
        await refreshVisibleData({ context: "Participant booking create refresh", silent: true });
        return;
      }

      const hadSeasonFilter = Boolean(state.attendanceSeasonId);
      const refreshOk = await refreshVisibleData({ context: "Participant booking refresh", silent: false });
      const bookingPersisted = state.seasonBookings.some((entry) => entry.id === optimisticBooking.id);
      const participantPersisted = state.participants.some((entry) => entry.season_booking_id === optimisticBooking.id);

      if (!refreshOk || !bookingPersisted || !participantPersisted) {
        notify("Teilnehmer konnte nicht dauerhaft in Supabase bestätigt werden. Bitte Buchungen und Teilnehmerliste prüfen.", true);
        return;
      }

      if (state.attendanceSeasonId) {
        state.attendanceSeasonId = null;
      }
      state.selectedSeasonId = null;
      participantForm.reset();
      persistOfflineCache();
      render();
      notify(hadSeasonFilter
        ? "Teilnehmer als 1x TRAIN eingebucht. Ansicht wurde auf Alle Seasons umgestellt."
        : "Teilnehmer als 1x TRAIN eingebucht.");
    } catch (error) {
      console.error("Participant create failed", error);
      notify(`Teilnehmer konnte nicht gespeichert werden: ${error?.message || "Unerwarteter Fehler"}`, true);
    }
  }

async function handleParticipantDelete(participant, course) {
  try {
    if (!participant || !course || !canEditCourse(course)) {
      return;
    }

    if (state.isOffline) {
      notify("Teilnehmer können nur online gelöscht werden.", true);
      return;
    }

    const booking = getParticipantSeasonBooking(participant);
    if (booking) {
      const focusedStandaloneSession = getAttendanceStandaloneFocusSession(course.id);
      const sessionDate = focusedStandaloneSession?.session_date || getEffectiveAttendanceDate();
      const session = focusedStandaloneSession || getSessionForCourseAndDate(course.id, sessionDate);
      if (!session?.id) {
        notify("Für diesen Schritt braucht die App einen konkreten Season-Termin. Bitte oben einen gültigen Termin auswählen.", true);
        return;
      }

      if (getSessionExclusionForParticipantSession(participant.id, session.id)) {
        notify(`${participant.full_name} ist für diesen Termin bereits ausgesetzt.`, true);
        return;
      }

      openDeleteParticipantModal({
        mode: "exclude-session",
        booking,
        participant,
        course,
        session,
        text: `${participant.full_name} wird nur aus diesem einen Termin am ${formatDateLabel(session.session_date)} entfernt. Alle anderen Termine seiner Season-Buchung bleiben unverändert bestehen.`,
        confirmLabel: "Nur diesen Termin entfernen",
      });
      return;
    }

    const confirmed = window.confirm(`Soll ${participant.full_name} wirklich aus ${course.name} gelöscht werden?`);
    if (!confirmed) {
      return;
    }

    const beatOutDeleteResult = await state.supabase
      .from("beat_out_entries")
      .delete()
      .eq("participant_id", participant.id);

    if (beatOutDeleteResult.error) {
      notify(getFriendlySupabaseMessage(beatOutDeleteResult.error, "BEAT-OUTs des Teilnehmers konnten nicht gelöscht werden."), true);
      return;
    }

    const recordDeleteResult = await state.supabase
      .from("attendance_records")
      .delete()
      .eq("participant_id", participant.id);

    if (recordDeleteResult.error) {
      notify(getFriendlySupabaseMessage(recordDeleteResult.error, "Anwesenheiten des Teilnehmers konnten nicht gelöscht werden."), true);
      return;
    }

    const participantDeleteResult = await state.supabase
      .from("participants")
      .delete()
      .eq("id", participant.id);

    if (participantDeleteResult.error) {
      notify(getFriendlySupabaseMessage(participantDeleteResult.error, "Teilnehmer konnte nicht gelöscht werden."), true);
      return;
    }

      state.participants = state.participants.filter((entry) => entry.id !== participant.id);
      state.records = state.records.filter((entry) => entry.participant_id !== participant.id);
      state.beatOutEntries = state.beatOutEntries.filter((entry) => entry.participant_id !== participant.id);
      clearOptimisticVisibility("participants");
      clearOptimisticVisibility("records");
      clearOptimisticVisibility("beatOutEntries");
      state.acceptEmptyFetch.participants = true;
      state.acceptEmptyFetch.records = true;
      state.acceptEmptyFetch.beatOutEntries = true;
      persistOfflineCache();
      render();
      notify(`${participant.full_name} wurde gelöscht.`);
      await refreshVisibleData({ context: "Participant delete refresh", silent: true });
  } catch (error) {
    console.error("Participant delete failed", error);
    notify(`Teilnehmer konnte nicht gelöscht werden: ${error?.message || "Unerwarteter Fehler"}`, true);
  }
}

async function performSeasonBookingDayRemoval({ booking, participant, course, remainingDays, nextPackageType }) {
  const updateResult = await state.supabase
    .from("season_bookings")
    .update({
      package_type: nextPackageType,
      selected_days: remainingDays,
    })
    .eq("id", booking.id);

  if (updateResult.error) {
    notify(getFriendlySupabaseMessage(updateResult.error, "Season-Buchung konnte nicht angepasst werden."), true);
    return;
  }

  state.seasonBookings = state.seasonBookings.map((entry) => {
    if (entry.id !== booking.id) {
      return entry;
    }
    return {
      ...entry,
      package_type: nextPackageType,
      selected_days: remainingDays,
    };
  });
  markOptimisticVisibility("seasonBookings", 60000);
  state.acceptEmptyFetch.seasonBookings = false;

  const relevantCourses = resolveRelevantCoursesForDays(remainingDays);
  if (!relevantCourses.ok) {
    notify(relevantCourses.message, true);
    return;
  }

  const syncResult = await syncSeasonBookingParticipants({
    bookingId: booking.id,
    seasonId: booking.season_id,
    fullName: booking.full_name,
    phone: booking.phone,
    selectedDays: remainingDays,
    startDate: booking.start_date || null,
    relevantCourses: relevantCourses.data,
  });

  if (!syncResult.ok) {
    notify(syncResult.message, true);
    return;
  }

  persistOfflineCache();
  render();
  notify(`${participant.full_name} wurde aus ${course.name} für die gesamte Season entfernt.`);
  await refreshVisibleData({ context: "Participant booking delete refresh", silent: true });
}

async function excludeParticipantFromSingleSession({ booking, participant, session }) {
  const exclusionInsertResult = await state.supabase
    .from("session_exclusions")
    .insert({
      session_id: session.id,
      participant_id: participant.id,
      season_booking_id: booking?.id || participant.season_booking_id || null,
    })
    .select("id, session_id, participant_id, season_booking_id, created_at")
    .single();

  if (exclusionInsertResult.error) {
    notify(getFriendlySupabaseMessage(exclusionInsertResult.error, "Teilnehmer konnte nicht nur für diesen Termin entfernt werden."), true);
    return;
  }

  const [recordDeleteResult, beatOutDeleteResult] = await Promise.all([
    state.supabase
      .from("attendance_records")
      .delete()
      .eq("session_id", session.id)
      .eq("participant_id", participant.id),
    state.supabase
      .from("beat_out_entries")
      .delete()
      .eq("session_id", session.id)
      .eq("participant_id", participant.id),
  ]);

  if (recordDeleteResult.error) {
    notify(getFriendlySupabaseMessage(recordDeleteResult.error, "Anwesenheit für den ausgesetzten Termin konnte nicht bereinigt werden."), true);
    return;
  }

  if (beatOutDeleteResult.error) {
    notify(getFriendlySupabaseMessage(beatOutDeleteResult.error, "BEAT-OUT für den ausgesetzten Termin konnte nicht bereinigt werden."), true);
    return;
  }

  state.sessionExclusions = [
    exclusionInsertResult.data,
    ...state.sessionExclusions.filter((entry) => entry.id !== exclusionInsertResult.data.id),
  ];
  state.records = state.records.filter((entry) => !(entry.session_id === session.id && entry.participant_id === participant.id));
  state.beatOutEntries = state.beatOutEntries.filter((entry) => !(entry.session_id === session.id && entry.participant_id === participant.id));
  persistOfflineCache();
  render();
  notify(`${participant.full_name} ist nur für ${formatDateLabel(session.session_date)} ausgesetzt.`);
}

async function restoreParticipantSessionExclusion(exclusion) {
  if (!exclusion?.id) {
    return;
  }

  const deleteResult = await state.supabase
    .from("session_exclusions")
    .delete()
    .eq("id", exclusion.id);

  if (deleteResult.error) {
    notify(getFriendlySupabaseMessage(deleteResult.error, "Termin-Ausschluss konnte nicht aufgehoben werden."), true);
    return;
  }

  state.sessionExclusions = state.sessionExclusions.filter((entry) => entry.id !== exclusion.id);
  persistOfflineCache();
  render();
  notify("Teilnehmer ist für diesen Termin wieder aktiv.");
}

async function syncSeasonBookingParticipants({ bookingId, seasonId, fullName, phone, selectedDays, startDate, relevantCourses }) {
  const existingParticipants = state.participants.filter((participant) => participant.season_booking_id === bookingId);
  const existingByWeekday = new Map(
    existingParticipants
      .map((participant) => {
        const course = state.courses.find((entry) => entry.id === participant.course_id);
        return course ? [normalizeWeekdayLabel(course.weekday), participant] : null;
      })
      .filter(Boolean),
  );

  const desiredByWeekday = new Map(relevantCourses.map((entry) => [normalizeWeekdayLabel(entry.weekday), entry.course]));

  for (const participant of existingParticipants) {
    const course = state.courses.find((entry) => entry.id === participant.course_id);
    if (!course || !desiredByWeekday.has(normalizeWeekdayLabel(course.weekday))) {
      const deleteResult = await state.supabase
        .from("participants")
        .delete()
        .eq("id", participant.id);

      if (deleteResult.error) {
        return {
          ok: false,
          message: getFriendlySupabaseMessage(deleteResult.error, "Teilnehmer konnten nicht aus der alten Buchung entfernt werden."),
        };
      }

      state.participants = state.participants.filter((entry) => entry.id !== participant.id);
    }
  }

  for (const [weekday, course] of desiredByWeekday.entries()) {
    const existing = existingByWeekday.get(weekday);
      if (existing) {
        const updateResult = await state.supabase
          .from("participants")
          .update({
            course_id: course.id,
            full_name: fullName,
            phone: phone || null,
            season_id: seasonId,
            season_booking_id: bookingId,
          })
          .select("id, course_id, full_name, phone, created_at, season_id, season_booking_id")
          .eq("id", existing.id);

      if (updateResult.error) {
        return {
          ok: false,
          message: getFriendlySupabaseMessage(updateResult.error, "Teilnehmer konnten nicht aktualisiert werden."),
        };
      }

      const updatedParticipant = Array.isArray(updateResult.data) ? updateResult.data[0] : null;
      if (updatedParticipant) {
        state.participants = [
          updatedParticipant,
          ...state.participants.filter((entry) => entry.id !== updatedParticipant.id),
        ].sort((left, right) => String(left.full_name || "").localeCompare(String(right.full_name || "")));
      }
    } else {
      const insertResult = await state.supabase
        .from("participants")
        .insert({
          course_id: course.id,
          full_name: fullName,
          phone: phone || null,
          season_id: seasonId,
          season_booking_id: bookingId,
        })
        .select("id, course_id, full_name, phone, created_at, season_id, season_booking_id")
        .single();

      if (insertResult.error) {
        return {
          ok: false,
          message: getFriendlySupabaseMessage(insertResult.error, "Teilnehmer konnten nicht für die Buchung angelegt werden."),
        };
      }

      state.participants = [
        insertResult.data,
        ...state.participants.filter((entry) => entry.id !== insertResult.data.id),
      ].sort((left, right) => String(left.full_name || "").localeCompare(String(right.full_name || "")));
    }
  }

  markOptimisticVisibility("participants", 60000);
  state.acceptEmptyFetch.participants = false;
  return { ok: true };
}

function openBookingEdit(booking) {
  if (state.bookingSaving) return;
  if (!seasonBookingForm || !booking) {
    return;
  }

  state.editingBookingId = booking.id;
  document.querySelector('#bookingContactSelect').value = '';
  seasonBookingForm.querySelector('input[name="bookingId"]').value = booking.id;
  bookingSeasonSelect.value = booking.season_id;
  seasonBookingForm.querySelector('input[name="fullName"]').value = booking.full_name;
  seasonBookingForm.querySelector('input[name="phone"]').value = booking.phone || "";
  seasonBookingForm.querySelector('input[name="startDate"]').value = booking.start_date || "";
  bookingPackageSelect.value = booking.package_type;

  Array.from(seasonBookingForm.querySelectorAll('input[name="selectedDays"]')).forEach((input) => {
    input.checked = Array.isArray(booking.selected_days) && booking.selected_days.includes(input.value);
  });

  syncBookingDayInputs();
  if (saveBookingBtn) {
    saveBookingBtn.textContent = "Buchung aktualisieren";
  }
  cancelBookingEditBtn?.classList.remove("hidden");
  scrollToSection("#bookingPanel");
  showBookingStep(0);
  clearBookingErrors();
  document.querySelector('#bookingContactDetails').open = Boolean(booking.phone);
}

function resetBookingForm() {
  if (!seasonBookingForm) {
    return;
  }

  state.editingBookingId = null;
  seasonBookingForm.reset();
  seasonBookingForm.querySelector('input[name="bookingId"]').value = "";
  if (bookingSeasonSelect && state.selectedSeasonId) {
    bookingSeasonSelect.value = state.selectedSeasonId;
  }
  if (saveBookingBtn) {
    saveBookingBtn.textContent = "Buchung speichern";
  }
  cancelBookingEditBtn?.classList.add("hidden");
  syncBookingDayInputs();
  clearBookingErrors();
  document.querySelector('#bookingContactDetails').open = false;
  showBookingStep(0, false);
}

async function toggleBookingLevelUpCount(booking) {
  if (!booking || !isAdmin() || !state.supabase) {
    return;
  }

  const nextValue = booking.counts_for_level_up === false;
  const updateResult = await state.supabase
    .from("season_bookings")
    .update({ counts_for_level_up: nextValue })
    .eq("id", booking.id);

  if (updateResult.error) {
    notify(getFriendlySupabaseMessage(updateResult.error, "Level-Up-Zuordnung konnte nicht aktualisiert werden."), true);
    return;
  }

  state.seasonBookings = state.seasonBookings.map((entry) => (
    entry.id === booking.id
      ? { ...entry, counts_for_level_up: nextValue }
      : entry
  ));

  render();
  notify(nextValue
    ? `${booking.full_name} zählt in ${state.seasons.find((entry) => entry.id === booking.season_id)?.name || "dieser Season"} für Level-Up mit.`
    : `${booking.full_name} zählt in ${state.seasons.find((entry) => entry.id === booking.season_id)?.name || "dieser Season"} nicht für Level-Up mit.`);
}

async function handleParticipantMove(participant, currentCourse) {
  if (!participant || !currentCourse || !canEditCourse(currentCourse)) {
    return;
  }

  if (state.isOffline) {
    notify("Umbuchungen sind nur online möglich.", true);
    return;
  }

  if (!moveParticipantModal || !moveParticipantTargetCourse || !moveParticipantText) {
    notify("Umbuchungsfenster konnte nicht geöffnet werden.", true);
    return;
  }

  const sessionDate = getEffectiveAttendanceDate();
  const activeSession = getSessionForCourseAndDate(currentCourse.id, sessionDate);
  const booking = getParticipantSeasonBooking(participant, {
    seasonId: activeSession?.season_id || participant.season_id || state.attendanceSeasonId || state.selectedSeasonId || null,
  });
  const incomingOverride = activeSession ? getSessionOverrideForTarget(participant.id, activeSession.id) : null;

  if (incomingOverride) {
    const removeConfirmed = window.confirm(`Soll die Einzeltermin-Umbuchung für ${participant.full_name} wieder aufgehoben werden?`);
    if (!removeConfirmed) {
      return;
    }
    await removeSessionOverride(incomingOverride, participant.full_name);
    return;
  }

  if (booking) {
    let sourceSessionId = activeSession?.id || null;
    if (!sourceSessionId) {
      try {
        sourceSessionId = await ensureSession(currentCourse.id, sessionDate);
      } catch (error) {
        notify(error.message, true);
        return;
      }
    }

    const bookingSeason = state.seasons.find((entry) => entry.id === booking.season_id) || null;
    const isSourceSessionPartOfSeason = getSeasonSessions(booking.season_id).some((session) => session.id === sourceSessionId);
    if (bookingSeason && !isSourceSessionPartOfSeason) {
      notify(`Termin-Umbuchungen sind nur für Termine möglich, die zur Season ${bookingSeason.name} gehören.`, true);
      return;
    }

    const availableSessions = getAvailableSessionMoveTargets(participant, booking, sourceSessionId);
    if (!availableSessions.length) {
      notify("Für diese Buchung gibt es in der Season aktuell keinen passenden Ausweichtermin auf einem anderen Trainingstag.", true);
      return;
    }

    state.moveParticipantContext = {
      mode: "session",
      participantId: participant.id,
      bookingId: booking.id,
      currentCourseId: currentCourse.id,
      sourceSessionId,
      availableTargetSessionIds: availableSessions.map((entry) => entry.session.id),
    };

    if (moveParticipantTitle) {
      moveParticipantTitle.textContent = "Einzeltermin umbuchen";
    }
    if (moveParticipantTargetLabel) {
      moveParticipantTargetLabel.textContent = "Zieltermin";
    }
    if (moveParticipantSubmitBtn) {
      moveParticipantSubmitBtn.textContent = "Termin-Umbuchung speichern";
    }
    moveParticipantText.textContent = `${participant.full_name} wird nur für den Termin am ${formatDateLabel(sessionDate)} auf einen konkreten Ersatztermin umgebucht. Die Season-Buchung bleibt dabei unverändert.`;
    moveParticipantTargetCourse.innerHTML = "";
    availableSessions.forEach(({ session, course }) => {
      const option = document.createElement("option");
      option.value = session.id;
      option.textContent = `${formatDateLabel(session.session_date)} | ${course.name} (${course.weekday}${course.time ? `, ${course.time} Uhr` : ""})`;
      moveParticipantTargetCourse.appendChild(option);
    });
    moveParticipantModal.classList.remove("hidden");
    return;
  }

  const availableCourses = state.courses.filter((course) => course.id !== currentCourse.id);
  if (!availableCourses.length) {
    notify("Es gibt keinen anderen Kurs zum Umbuchen.", true);
    return;
  }

  state.moveParticipantContext = {
    mode: "permanent",
    participantId: participant.id,
    currentCourseId: currentCourse.id,
    availableCourseIds: availableCourses.map((course) => course.id),
  };

  if (moveParticipantTitle) {
    moveParticipantTitle.textContent = "Teilnehmer umbuchen";
  }
  if (moveParticipantTargetLabel) {
    moveParticipantTargetLabel.textContent = "Zielkurs";
  }
  if (moveParticipantSubmitBtn) {
    moveParticipantSubmitBtn.textContent = "Umbuchung speichern";
  }
  moveParticipantText.textContent = `${participant.full_name} von ${currentCourse.name} in einen anderen Kurs verschieben.`;
  moveParticipantTargetCourse.innerHTML = "";
  availableCourses.forEach((course) => {
    const option = document.createElement("option");
    option.value = course.id;
    option.textContent = `${course.name} (${course.weekday}${course.time ? `, ${course.time} Uhr` : ""})`;
    moveParticipantTargetCourse.appendChild(option);
  });
  moveParticipantModal.classList.remove("hidden");
}

async function handleMoveParticipantSubmit(event) {
  event.preventDefault();

  const context = state.moveParticipantContext;
  if (!context) {
    return;
  }

  if (context.mode === "booking-renewal") {
    const booking = state.seasonBookings.find((entry) => entry.id === context.bookingId) || null;
    const sourceSeason = state.seasons.find((entry) => entry.id === context.sourceSeasonId) || null;
    const targetSeason = state.seasons.find((entry) => entry.id === moveParticipantTargetCourse.value) || null;
    if (!booking || !sourceSeason || !targetSeason) {
      notify("Die Ziel-Season konnte nicht aufgelöst werden.", true);
      closeMoveParticipantModal();
      return;
    }

    const result = await cloneBookingIntoSeason(booking, targetSeason);
    if (!result.ok) {
      notify(result.message, true);
      return;
    }

    if (booking.contact_status !== "zugesagt") {
      await updateBookingContactStatus(booking, "zugesagt", { silent: true });
    }

    state.selectedSeasonId = targetSeason.id;
    closeMoveParticipantModal();
    await fetchSupportData();
    persistOfflineCache();
    render();
    notify(`${booking.full_name} wurde in ${targetSeason.name} übernommen.`);
    return;
  }

  if (context.mode === "trial-session") {
    const trial = state.trialRequests.find((entry) => entry.id === context.trialId);
    const targetSession = state.sessions.find((entry) => entry.id === moveParticipantTargetCourse.value);
    const targetCourse = targetSession ? state.courses.find((entry) => entry.id === targetSession.course_id) : null;
    if (!trial || !targetSession || !targetCourse) {
      notify("Der Zieltermin konnte nicht aufgelöst werden.", true);
      closeMoveParticipantModal();
      return;
    }

    const updateResult = await state.supabase
      .from("trial_requests")
      .update({
        attendance_session_id: targetSession.id,
        course_id: targetCourse.id,
      })
      .eq("id", trial.id);

    if (updateResult.error) {
      notify(getFriendlySupabaseMessage(updateResult.error, "Probetraining konnte nicht umgebucht werden."), true);
      return;
    }

    state.trialRequests = state.trialRequests.map((entry) => (
      entry.id === trial.id
        ? { ...entry, attendance_session_id: targetSession.id, course_id: targetCourse.id }
        : entry
    ));
    closeMoveParticipantModal();
    render();
    notify(`${trial.full_name} wurde auf ${formatDateLabel(targetSession.session_date)} umgebucht.`);
    await refreshVisibleData({ context: "Trial rebook refresh", silent: true });
    return;
  }

  if (context.mode === "dropin-session") {
    const dropIn = state.dropInBookings.find((entry) => entry.id === context.dropInId);
    const targetSession = state.sessions.find((entry) => entry.id === moveParticipantTargetCourse.value);
    const targetCourse = targetSession ? state.courses.find((entry) => entry.id === targetSession.course_id) : null;
    if (!dropIn || !targetSession || !targetCourse) {
      notify("Der Zieltermin konnte nicht aufgelöst werden.", true);
      closeMoveParticipantModal();
      return;
    }

    const updateResult = await state.supabase
      .from("drop_in_bookings")
      .update({
        attendance_session_id: targetSession.id,
        course_id: targetCourse.id,
      })
      .eq("id", dropIn.id);

    if (updateResult.error) {
      notify(updateResult.error.code === "23505"
        ? "Diese Person ist über diesen Anbieter bereits im Zieltermin eingebucht."
        : getFriendlySupabaseMessage(updateResult.error, "Einzelbuchung konnte nicht umgebucht werden."), true);
      return;
    }

    state.dropInBookings = state.dropInBookings.map((entry) => (
      entry.id === dropIn.id
        ? { ...entry, attendance_session_id: targetSession.id, course_id: targetCourse.id }
        : entry
    ));
    closeMoveParticipantModal();
    render();
    notify(`${dropIn.full_name} wurde auf ${formatDateLabel(targetSession.session_date)} umgebucht.`);
    await refreshVisibleData({ context: "Drop-in rebook refresh", silent: true });
    return;
  }

  const participant = state.participants.find((entry) => entry.id === context.participantId);
  const currentCourse = state.courses.find((entry) => entry.id === context.currentCourseId);
  if (!participant || !currentCourse) {
    notify("Umbuchung konnte nicht vorbereitet werden.", true);
    closeMoveParticipantModal();
    return;
  }

  if (context.mode === "session") {
    const booking = state.seasonBookings.find((entry) => entry.id === context.bookingId);
    const targetSession = state.sessions.find((entry) => entry.id === moveParticipantTargetCourse.value);
    const sourceSession = state.sessions.find((entry) => entry.id === context.sourceSessionId);
    const targetCourse = targetSession ? state.courses.find((entry) => entry.id === targetSession.course_id) : null;

    if (!booking || !targetSession || !sourceSession || !targetCourse) {
      notify("Der Zieltermin konnte nicht aufgeloest werden.", true);
      closeMoveParticipantModal();
      return;
    }

    const existingOverride = getSessionOverrideForSource(participant.id, sourceSession.id);
    if (existingOverride) {
      const removeResult = await state.supabase
        .from("session_overrides")
        .delete()
        .eq("id", existingOverride.id);

      if (removeResult.error) {
        notify(getFriendlySupabaseMessage(removeResult.error, "Vorherige Termin-Umbuchung konnte nicht ersetzt werden."), true);
        return;
      }
    }

    const overrideResult = await state.supabase
      .from("session_overrides")
      .insert({
        season_booking_id: booking.id,
        participant_id: participant.id,
        source_session_id: sourceSession.id,
        target_session_id: targetSession.id,
      })
      .select("id, season_booking_id, participant_id, source_session_id, target_session_id, created_at")
      .single();

    if (overrideResult.error) {
      notify(getFriendlySupabaseMessage(overrideResult.error, "Einzeltermin-Umbuchung konnte nicht gespeichert werden."), true);
      return;
    }

    state.sessionOverrides = [
      overrideResult.data,
      ...state.sessionOverrides.filter((entry) => entry.id !== overrideResult.data.id && !(entry.participant_id === participant.id && entry.source_session_id === sourceSession.id)),
    ];
    if (attendanceDate) {
      attendanceDate.value = targetSession.session_date;
    }
    state.selectedCourseId = targetCourse.id;
    closeMoveParticipantModal();
    render();
    notify(`${participant.full_name} wurde für ${formatDateLabel(targetSession.session_date)} nach ${targetCourse.name} umgebucht.`);
    await refreshVisibleData({ context: "Session override refresh", silent: true });
    return;
  }

  const targetCourse = state.courses.find((entry) => entry.id === moveParticipantTargetCourse.value);
  if (!targetCourse) {
    notify("Umbuchung konnte nicht vorbereitet werden.", true);
    closeMoveParticipantModal();
    return;
  }

  if (participant.season_booking_id) {
    const booking = state.seasonBookings.find((entry) => entry.id === participant.season_booking_id);
    if (booking) {
      const currentWeekday = currentCourse.weekday;
      const nextWeekday = targetCourse.weekday;
      const alreadyIncluded = booking.selected_days.includes(nextWeekday) && nextWeekday !== currentWeekday;

      if (alreadyIncluded) {
        notify(`Der Zieltag ${nextWeekday} ist in dieser Season-Buchung bereits enthalten.`, true);
        return;
      }

      const updatedDays = booking.selected_days.map((day) => day === currentWeekday ? nextWeekday : day);
      const bookingResult = await state.supabase
        .from("season_bookings")
        .update({ selected_days: updatedDays })
        .eq("id", booking.id);

      if (bookingResult.error) {
        notify(getFriendlySupabaseMessage(bookingResult.error, "Season-Buchung konnte nicht angepasst werden."), true);
        return;
      }
    }
  }

  const participantResult = await state.supabase
    .from("participants")
    .update({ course_id: targetCourse.id })
    .eq("id", participant.id);

  if (participantResult.error) {
    notify(getFriendlySupabaseMessage(participantResult.error, "Teilnehmer konnte nicht umgebucht werden."), true);
    return;
  }

  closeMoveParticipantModal();
  await fetchVisibleCourses();
  await fetchSupportData();
  persistOfflineCache();
  render();
  notify(`${participant.full_name} wurde nach ${targetCourse.name} umgebucht.`);
}

function closeMoveParticipantModal() {
  state.moveParticipantContext = null;
  moveParticipantModal?.classList.add("hidden");
  moveParticipantForm?.reset();
  if (moveParticipantTitle) {
    moveParticipantTitle.textContent = "Teilnehmer umbuchen";
  }
  if (moveParticipantTargetLabel) {
    moveParticipantTargetLabel.textContent = "Zielkurs";
  }
  if (moveParticipantSubmitBtn) {
    moveParticipantSubmitBtn.textContent = "Umbuchung speichern";
  }
}

async function handleTrialCreate(event) {
  event.preventDefault();

  if (!state.supabase) {
    return;
  }

  const formData = new FormData(trialForm);
  const sessionId = normalizeOptionalId(formData.get("sessionId"));
  const selectedSession = sessionId ? state.sessions.find((entry) => entry.id === sessionId) : null;
  if (!selectedSession) {
    notify("Bitte zuerst einen gültigen Season-Termin für das Probetraining auswählen.", true);
    return;
  }
  const { error } = await state.supabase
    .from("trial_requests")
    .insert({
      course_id: selectedSession.course_id,
      attendance_session_id: selectedSession.id,
      full_name: String(formData.get("fullName")).trim(),
      email: String(formData.get("email")).trim(),
      phone: String(formData.get("phone")).trim(),
      status: "angefragt",
    });

  if (error) {
    notify(error.message, true);
    return;
  }

  trialForm.reset();
  await fetchSupportData();
  render();
  notify("Probetraining angelegt.");
}

async function handleDropInCreate(event) {
  event.preventDefault();
  if (!state.supabase || state.dropInSaving) return;
  if (state.isOffline) return notify("Einzelbuchungen sind nur online möglich.", true);
  const formData = new FormData(dropInForm);
  const draft = {
    booking_provider: String(formData.get("bookingProvider") || "dropin"),
    attendance_session_id: String(formData.get("sessionId") || ""),
    full_name: String(formData.get("fullName") || "").trim(),
    email: String(formData.get("email") || "").trim(),
    phone: String(formData.get("phone") || "").trim(),
  };
  const errorMessage = getSingleBookingError(draft);
  if (errorMessage) return notify(errorMessage, true);
  const selectedSession = state.sessions.find((entry) => entry.id === draft.attendance_session_id);
  state.dropInSaving = true;
  const submit = dropInForm.querySelector('[type="submit"]');
  submit.disabled = true;
  submit.textContent = "Wird eingebucht …";
  try {
    const payload = { ...draft, course_id: selectedSession.course_id, status: "gebucht" };
    // Keep ordinary drop-ins working before the optional database update is installed.
    if (draft.booking_provider === "dropin") delete payload.booking_provider;
    const { error } = await state.supabase.from("drop_in_bookings").insert(payload);
    if (error) {
      const message = error.code === "23505"
        ? "Diese Person ist über diesen Anbieter bereits in diesem Training eingebucht."
        : ["PGRST204", "42703"].includes(error.code)
          ? "Bitte zuerst supabase-aggregators.sql in Supabase ausführen. Deine Eingaben bleiben erhalten."
          : getFriendlySupabaseMessage(error, "Die Einzelbuchung konnte nicht gespeichert werden.");
      notify(message, true);
      return;
    }
    dropInForm.reset();
    dropInForm.elements.bookingProvider.value = draft.booking_provider;
    document.querySelector("#dropInProviderFilter").value = "all";
    await fetchSupportData();
    render();
    renderDropInSessionSelect(selectedSession.id);
    notify(`${draft.full_name} wurde über ${getSingleBookingLabel(draft)} eingebucht.`);
  } catch {
    notify("Die Verbindung wurde unterbrochen. Bitte die Buchungsliste vor einem erneuten Versuch prüfen.", true);
  } finally {
    state.dropInSaving = false;
    submit.disabled = false;
    submit.textContent = "Teilnehmer einbuchen";
  }
}

function getSingleBookingLabel(entry) {
  return ({ egym: "eGYM", hansefit: "Hansefit", special: "Special · kostenlos" })[entry?.booking_provider] || "DROP-IN";
}

function getSingleBookingError(draft) {
  if (!["dropin", "egym", "hansefit", "special"].includes(draft.booking_provider)) return "Bitte einen gültigen Anbieter auswählen.";
  if (!draft.full_name.trim()) return "Bitte Vor- und Nachnamen eingeben.";
  const session = state.sessions.find((entry) => entry.id === draft.attendance_session_id);
  const course = session && state.courses.find((entry) => entry.id === session.course_id);
  if (!session || !course) return "Bitte einen gültigen Trainingstermin auswählen.";
  if (Boolean(course.special_date) !== (draft.booking_provider === "special")) return "Bitte kostenlose Specials mit der Buchungsart Special und dem passenden Specialtermin einbuchen.";
  if (!canEditCourse(course)) return "Du kannst nur in deine eigenen Kurse einbuchen.";
  const duplicate = state.dropInBookings.some((entry) => entry.status !== "abgesagt"
    && entry.attendance_session_id === session.id
    && (entry.booking_provider || "dropin") === draft.booking_provider
    && entry.full_name.trim().toLocaleLowerCase("de") === draft.full_name.trim().toLocaleLowerCase("de"));
  return duplicate ? "Diese Person ist über diesen Anbieter bereits in diesem Training eingebucht." : null;
}

function openSingleBookingForm(entry = null, sessionId = null) {
  if (state.dropInSaving) return;
  dropInForm.reset();
  if (entry) {
    dropInForm.elements.bookingProvider.value = entry.booking_provider || "dropin";
    dropInForm.elements.fullName.value = entry.full_name;
    dropInForm.elements.email.value = entry.email || "";
    dropInForm.elements.phone.value = entry.phone || "";
  }
  const targetSession = state.sessions.find(session => session.id === sessionId);
  if (!entry && state.courses.some(course => course.id === targetSession?.course_id && course.special_date)) {
    dropInForm.elements.bookingProvider.value = "special";
  }
  setActiveSection("#trialsPanel");
  renderDropInSessionSelect(sessionId || "");
  document.querySelector("#singleBookingSection").scrollIntoView({ behavior: "smooth", block: "start" });
  (entry ? dropInSessionSelect : dropInForm.elements.fullName).focus({ preventScroll: true });
}

function render() {
  workoutTimer.sync();
  wixIntegration.render();
  permanentPlansUI.render();
  trainingManagement.render();
  pushReminders.render();
  const connected = Boolean(state.supabase);
  const loggedIn = Boolean(state.session && state.profile);
  const appUnlocked = loggedIn && (state.profile.role === "admin" || state.profile.role === "trainer");
  document.body.classList.toggle("workspace-active", appUnlocked);
  const recoveryMode = isRecoveryMode();
  const availableSections = getAvailableSections({ connected, loggedIn, appUnlocked });
  const navigationSections = getNavigationSections(availableSections, { connected, loggedIn, appUnlocked });
  if (state.editingCourseId && !state.courses.some((course) => course.id === state.editingCourseId)) {
    state.editingCourseId = null;
  }
  syncCourseFormToSelection();
  cancelCourseEditBtn?.classList.toggle("hidden", !state.editingCourseId);
  ensureActiveSection(availableSections, { connected, loggedIn, appUnlocked });

  contentPanels.forEach((panel) => {
    const panelId = `#${panel.id}`;
    const shouldShow = availableSections.includes(panelId) && state.activeSection === panelId;
    panel.classList.toggle("hidden", !shouldShow);
  });

  const shouldShowSetupPanel = !appUnlocked || state.activeSection === "#sessionPanel";
  setupPanel?.classList.toggle("hidden", !shouldShowSetupPanel);

  updatePasswordForm.classList.toggle("hidden", !loggedIn || !recoveryMode || state.activeSection !== "#sessionPanel");

  statusHeadline.textContent = loggedIn
    ? state.profile.role === "pending"
      ? "Freigabe ausstehend"
      : recoveryMode
        ? "Passwort aktualisieren"
        : "Bereit für den Einsatz"
    : connected
      ? "Bitte anmelden"
      : "Setup erforderlich";
  statusText.textContent = loggedIn
    ? state.profile.role === "pending"
      ? "Konto angelegt, aber noch ohne gültige Einladung freigeschaltet."
      : `${state.profile.full_name} ist angemeldet`
    : connected
      ? "Supabase ist verbunden. Bitte einloggen oder Konto anlegen."
      : "Bitte config.js und Supabase-Schema einrichten.";
  if (statusMeta && !statusMeta.dataset.locked) {
    statusMeta.textContent = loggedIn
      ? "Bereit für den Tagesbetrieb"
      : connected
        ? "Warte auf Anmeldung"
        : "Setup offen";
  }
  heroLogoutBtn?.classList.toggle("hidden", !loggedIn);
  backendStatus.textContent = connected ? "Supabase verbunden" : "Nicht verbunden";
  offlineStatus.textContent = "Live-Daten aktiv";
  userStatus.textContent = loggedIn ? state.profile.full_name : "Niemand angemeldet";
  sessionName.textContent = state.profile?.full_name || "-";
  sessionRole.textContent = state.profile?.role || "-";
  sessionMode.textContent = state.profile?.role === "trainer" ? "Heute zuerst" : state.profile?.role === "admin" ? "Dashboard zuerst" : "-";
  if (deleteCourseBtn) {
    deleteCourseBtn.disabled = !isAdmin() || !state.selectedCourseId;
  }

  renderSeasonSelects();
  renderSeasonDateEditor();
  renderSeasons();
  renderSeasonBookings();
  renderTrainerSelect();
  renderTrainerDirectory();
  renderTrialCourseSelect();
  renderDropInSessionSelect();
  renderInvites();
  renderTrials();
  renderDropIns();
  renderCampusOverview();
  renderWorkoutBuilder();
  renderExercises();
  renderFinishers();
  renderWarmups();
  renderMusic();
  renderSpecials();
  renderTodayDashboard();
  renderCourseList();
  renderEvents();
  renderPlanning();
  renderParticipants();
  renderAttendanceSessionOptions();
  renderMonthlyOverview();
  renderStats();
  renderBusinessDashboard();
  renderBeatOutAnalysis();
  renderReportPreview();
  renderMobileSessionSummary();
  renderParticipantProfile();
  renderExerciseDetailView();
  renderMusicDetailView();
  renderSpecialDetailView();
  updateNavigationVisibility(navigationSections);
  mobileMonthBtn?.classList.toggle("hidden", !isAdmin());
  mobileReportsBtn?.classList.toggle("hidden", !isAdmin());
  updateActiveNavLink();
}

function applyRoleLanding() {
  if (pushReminders.openPending()) return;
  if (!state.profile) {
    return;
  }

  if (state.profile.role === "trainer") {
    setTimeout(() => {
      setActiveSection("#todayPanel");
    }, 0);
    return;
  }

  if (state.profile.role === "admin") {
    setTimeout(() => {
      setActiveSection("#todayPanel");
    }, 0);
  }
}

function formatDateTimeLabel(dateValue) {
  if (!dateValue) {
    return "-";
  }

  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) {
    return String(dateValue);
  }

  return date.toLocaleString("de-DE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getExerciseFilterOptions(field) {
  const values = new Set();

  state.exercises.forEach((exercise) => {
    getExerciseFieldValues(exercise, field).forEach((value) => {
      if (value) {
        values.add(value);
      }
    });
  });

  return Array.from(values).sort((left, right) => left.localeCompare(right, "de"));
}

function hasActiveExerciseFilters() {
  return Boolean(
    (state.exerciseFilters.search || "").trim() ||
      state.exerciseFilters.category !== "all" ||
      state.exerciseFilters.focus !== "all" ||
      state.exerciseFilters.level !== "all" ||
      state.exerciseFilters.equipment !== "all" ||
      state.exerciseFilters.tag !== "all" ||
      state.exerciseFavoritesOnly ||
      state.exercisePinFavorites
  );
}

function resetExerciseFilters() {
  state.exerciseFilters = {
    search: "",
    category: "all",
    focus: "all",
    level: "all",
    equipment: "all",
    tag: "all",
  };
  state.exerciseFavoritesOnly = false;
  state.exercisePinFavorites = false;
}

function getSortedExercises(exercises) {
  const sorted = [...exercises];
  const directionFactor = state.exerciseSort.direction === "desc" ? -1 : 1;
  const field = state.exerciseSort.field || "title";
  const favoriteIds = new Set(state.exerciseFavorites.map((entry) => entry.exercise_id));

  sorted.sort((left, right) => {
    if (state.exercisePinFavorites) {
      const leftFavorite = favoriteIds.has(left.id);
      const rightFavorite = favoriteIds.has(right.id);
      if (leftFavorite !== rightFavorite) {
        return leftFavorite ? -1 : 1;
      }
    }

    const leftValue = String(left?.[field] || "").trim();
    const rightValue = String(right?.[field] || "").trim();
    const normalizedLeft = leftValue || "zzz";
    const normalizedRight = rightValue || "zzz";
    return normalizedLeft.localeCompare(normalizedRight, "de", { sensitivity: "base" }) * directionFactor;
  });

  return sorted;
}

function getActiveExerciseFilterChips() {
  const chips = [];
  const search = String(state.exerciseFilters.search || "").trim();
  if (search) {
    chips.push({ label: `Suche: ${search}`, action: () => {
      state.exerciseFilters.search = "";
      renderExercises();
    } });
  }

  const filterLabels = {
    category: "Körperbereich",
    focus: "Bewegungsmuster",
    level: "Muskelgruppe",
    equipment: "Ausrüstung",
    tag: "Tag",
  };

  Object.entries(filterLabels).forEach(([field, label]) => {
    const value = state.exerciseFilters[field];
    if (value && value !== "all") {
      chips.push({
        label: `${label}: ${value}`,
        action: () => {
          state.exerciseFilters[field] = "all";
          renderExercises();
        },
      });
    }
  });

  if (state.exerciseFavoritesOnly) {
    chips.push({
      label: "Nur Favoriten",
      action: () => {
        state.exerciseFavoritesOnly = false;
        renderExercises();
      },
    });
  }

  if (state.exercisePinFavorites) {
    chips.push({
      label: "Favoriten zuerst",
      action: () => {
        state.exercisePinFavorites = false;
        renderExercises();
      },
    });
  }

  return chips;
}

function renderExerciseTableHeader(table) {
  const thead = table?.querySelector("thead");
  if (!thead) {
    return;
  }

  const columns = [
    { field: "title", label: "Übung" },
    { field: "category", label: "Körperbereich" },
    { field: "focus", label: "Bewegungsmuster" },
    { field: "level", label: "Muskelgruppe" },
  ];

  thead.innerHTML = `
    <tr>
      ${columns
        .map(({ field, label }) => {
          const isActive = state.exerciseSort.field === field;
          const direction = isActive ? state.exerciseSort.direction : "none";
          const arrow = !isActive ? "↕" : direction === "asc" ? "↑" : "↓";
          return `
            <th>
              <button type="button" class="table-sort ${isActive ? "is-active" : ""}" data-exercise-sort="${escapeHtml(field)}" aria-label="${escapeHtml(label)} sortieren">
                <span>${escapeHtml(label)}</span>
                <span class="table-sort-indicator" aria-hidden="true">${arrow}</span>
              </button>
            </th>
          `;
        })
        .join("")}
      <th>Aktion</th>
    </tr>
  `;

  thead.querySelectorAll("[data-exercise-sort]").forEach((button) => {
    button.addEventListener("click", () => {
      const nextField = button.dataset.exerciseSort;
      if (!nextField) {
        return;
      }
      if (state.exerciseSort.field === nextField) {
        state.exerciseSort.direction = state.exerciseSort.direction === "asc" ? "desc" : "asc";
      } else {
        state.exerciseSort.field = nextField;
        state.exerciseSort.direction = "asc";
      }
      renderExercises();
    });
  });
}

function updateExerciseFilterSelect(select, values, allLabel, selectedValue) {
  if (!select) {
    return;
  }

  const current = String(selectedValue || "all");
  select.innerHTML = `<option value="all">${escapeHtml(allLabel)}</option>${values.map((value) => `<option value="${escapeHtml(value)}">${escapeHtml(value)}</option>`).join("")}`;
  select.value = values.includes(current) ? current : "all";
}

function getFilteredExercises() {
  const searchNeedle = String(state.exerciseFilters.search || "").trim().toLowerCase();
  const favoriteIds = new Set(state.exerciseFavorites.map((entry) => entry.exercise_id));

  return state.exercises.filter((exercise) => {
    if (state.exerciseFavoritesOnly && !favoriteIds.has(exercise.id)) {
      return false;
    }
    if (state.exerciseFilters.category !== "all" && !getExerciseFieldValues(exercise, "category").includes(state.exerciseFilters.category)) {
      return false;
    }
    if (state.exerciseFilters.focus !== "all" && !getExerciseFieldValues(exercise, "focus").includes(state.exerciseFilters.focus)) {
      return false;
    }
    if (state.exerciseFilters.level !== "all" && !getExerciseFieldValues(exercise, "level").includes(state.exerciseFilters.level)) {
      return false;
    }
    if (state.exerciseFilters.equipment !== "all" && !getExerciseFieldValues(exercise, "equipment").includes(state.exerciseFilters.equipment)) {
      return false;
    }
    if (state.exerciseFilters.tag !== "all" && !getExerciseFieldValues(exercise, "tag").includes(state.exerciseFilters.tag)) {
      return false;
    }

    if (!searchNeedle) {
      return true;
    }

    const haystack = [
      exercise.title,
      exercise.category,
      exercise.focus,
      exercise.level,
      exercise.equipment,
      getExerciseBodyRegionLabel(exercise),
      getExerciseMovementPatternLabel(exercise),
      getExerciseMuscleGroupLabel(exercise),
      getExerciseLoadProfileLabel(exercise),
      getExerciseUsageContextLabel(exercise),
      getExerciseJointLoadLabel(exercise),
      getExerciseContraindicationLabel(exercise),
      getExerciseOutdoorFitLabel(exercise),
      exercise.coachability,
      exercise.difficulty,
      exercise.setup_effort,
      exercise.easier_variant,
      exercise.harder_variant,
      exercise.coaching_cues,
      exercise.technique_cues,
      exercise.progression,
      exercise.regression,
      exercise.common_errors,
      exercise.correction,
      exercise.variants,
      exercise.description,
      ...(exercise.tags || []),
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();

    return haystack.includes(searchNeedle);
  });
}

function isExerciseFavorite(exerciseId) {
  return state.exerciseFavorites.some((entry) => entry.exercise_id === exerciseId);
}

function getExerciseById(exerciseId) {
  return state.exercises.find((exercise) => exercise.id === exerciseId) || null;
}

function getExerciseArrayField(exercise, field) {
  return Array.isArray(exercise?.[field])
    ? exercise[field].map((item) => String(item || "").trim()).filter(Boolean)
    : [];
}

function getExerciseBodyRegionLabel(exercise) {
  const explicit = getExerciseArrayField(exercise, "body_regions");
  return explicit.join(", ") || String(exercise?.category || "").trim();
}

function getExerciseMovementPatternLabel(exercise) {
  const explicit = getExerciseArrayField(exercise, "movement_patterns");
  return explicit.join(", ") || String(exercise?.movement_family || exercise?.focus || "").trim();
}

function getExerciseMuscleGroupLabel(exercise) {
  const explicit = getExerciseArrayField(exercise, "muscle_groups");
  return explicit.join(", ") || String(exercise?.level || "").trim();
}

function getExerciseEquipmentLabel(exercise) {
  const explicit = getExerciseArrayField(exercise, "equipment_items");
  return explicit.join(", ") || String(exercise?.equipment || "").trim();
}

function getExerciseLoadProfileLabel(exercise) {
  return getExerciseArrayField(exercise, "load_profile").join(", ");
}

function getExerciseUsageContextLabel(exercise) {
  return getExerciseArrayField(exercise, "usage_context").join(", ");
}

function getExerciseJointLoadLabel(exercise) {
  return getExerciseArrayField(exercise, "joint_load").join(", ");
}

function getExerciseContraindicationLabel(exercise) {
  return getExerciseArrayField(exercise, "contraindications").join(", ");
}

function getExerciseOutdoorFitLabel(exercise) {
  return getExerciseArrayField(exercise, "outdoor_fit").join(", ");
}

function getExerciseFieldValues(exercise, field) {
  switch (field) {
    case "category":
      return getExerciseArrayField(exercise, "body_regions");
    case "focus":
      return getExerciseArrayField(exercise, "movement_patterns").length
        ? getExerciseArrayField(exercise, "movement_patterns")
        : [String(exercise?.movement_family || exercise?.focus || "").trim()].filter(Boolean);
    case "level":
      return getExerciseArrayField(exercise, "muscle_groups").length
        ? getExerciseArrayField(exercise, "muscle_groups")
        : [String(exercise?.level || "").trim()].filter(Boolean);
    case "equipment":
      return getExerciseArrayField(exercise, "equipment_items").length
        ? getExerciseArrayField(exercise, "equipment_items")
        : [String(exercise?.equipment || "").trim()].filter(Boolean);
    case "tag":
      return Array.isArray(exercise?.tags)
        ? exercise.tags.map((tag) => String(tag || "").trim()).filter(Boolean)
        : [];
    default:
      return [String(exercise?.[field] || "").trim()].filter(Boolean);
  }
}

function closeExerciseDetailModal() {
  state.selectedExerciseId = null;
  exerciseDetailModal?.classList.add("hidden");
}

function openExerciseDetailModal(exerciseId) {
  state.selectedExerciseId = exerciseId;
  const exercise = getExerciseById(exerciseId);
  if (exercise) {
    registerCampusRecentItem({ type: "exercise", id: exercise.id, title: exercise.title || "Übung", panel: "#exercisePanel" });
  }
  renderExerciseDetailView();
}

function getFinisherById(finisherId) {
  return state.finishers.find((finisher) => finisher.id === finisherId) || null;
}

function getFinisherTypeLabel(finisher) {
  return String(finisher?.finisher_type || finisher?.category || "").trim();
}

function getFinisherIntensityLabel(finisher) {
  return String(finisher?.intensity || finisher?.focus || "").trim();
}

function getFinisherDurationLabel(finisher) {
  if (Number.isFinite(finisher?.duration_minutes)) {
    return `${finisher.duration_minutes} Min.`;
  }
  const fallback = String(finisher?.level || "").trim();
  return fallback ? (/\bmin\b/i.test(fallback) ? fallback : `${fallback} Min.`) : "";
}

function getFinisherFocusAreas(finisher) {
  const explicitAreas = Array.isArray(finisher?.focus_areas)
    ? finisher.focus_areas.map((item) => String(item || "").trim()).filter(Boolean)
    : [];
  if (explicitAreas.length) {
    return explicitAreas;
  }
  return Array.isArray(finisher?.tags)
    ? finisher.tags.map((item) => String(item || "").trim()).filter(Boolean)
    : [];
}

function getFinisherEquipmentLabel(finisher) {
  return String(finisher?.equipment || "").trim();
}

function closeFinisherDetailModal() {
  state.selectedFinisherId = null;
  finisherDetailModal?.classList.add("hidden");
}

function openFinisherDetailModal(finisherId) {
  state.selectedFinisherId = finisherId;
  const finisher = getFinisherById(finisherId);
  if (finisher) {
    registerCampusRecentItem({ type: "finisher", id: finisher.id, title: finisher.title || "Finisher", panel: "#finisherPanel" });
  }
  renderFinisherDetailView();
}

function getWarmupById(warmupId) {
  return state.warmups.find((warmup) => warmup.id === warmupId) || null;
}

function getWarmupTypeLabel(warmup) {
  return String(warmup?.warmup_type || warmup?.category || "").trim();
}

function getWarmupIntensityLabel(warmup) {
  return String(warmup?.intensity || warmup?.focus || "").trim();
}

function getWarmupDurationLabel(warmup) {
  if (Number.isFinite(warmup?.duration_minutes)) {
    return `${warmup.duration_minutes} Min.`;
  }
  const fallback = String(warmup?.level || "").trim();
  return fallback ? (/\bmin\b/i.test(fallback) ? fallback : `${fallback} Min.`) : "";
}

function getWarmupEquipmentLabel(warmup) {
  return String(warmup?.equipment || "").trim();
}

function getWarmupFocusAreas(warmup) {
  const explicitAreas = Array.isArray(warmup?.focus_areas)
    ? warmup.focus_areas.map((item) => String(item || "").trim()).filter(Boolean)
    : [];
  if (explicitAreas.length) {
    return explicitAreas;
  }
  return Array.isArray(warmup?.tags)
    ? warmup.tags.map((item) => String(item || "").trim()).filter(Boolean)
    : [];
}

function getWarmupGoalTags(warmup) {
  return Array.isArray(warmup?.goals)
    ? warmup.goals.map((item) => String(item || "").trim()).filter(Boolean)
    : [];
}

function getWarmupWeatherTags(warmup) {
  return Array.isArray(warmup?.weather_fit)
    ? warmup.weather_fit.map((item) => String(item || "").trim()).filter(Boolean)
    : [];
}

function closeWarmupDetailModal() {
  state.selectedWarmupId = null;
  warmupDetailModal?.classList.add("hidden");
}

function openWarmupDetailModal(warmupId) {
  state.selectedWarmupId = warmupId;
  const warmup = getWarmupById(warmupId);
  if (warmup) {
    registerCampusRecentItem({ type: "warmup", id: warmup.id, title: warmup.title || "Warm-Up", panel: "#warmupPanel" });
  }
  renderWarmupDetailView();
}

function getSpecialById(specialId) {
  return state.specials.find((special) => special.id === specialId) || null;
}

function isSpecialFavorite(specialId) {
  return state.specialFavorites.some((entry) => entry.special_id === specialId);
}

function hasActiveSpecialFilters() {
  return Boolean(
    String(state.specialsSearch || "").trim()
    || state.specialsDescription
    || state.specialsFavoritesOnly
    || state.specialsPinFavorites
    || (state.specialsSort && state.specialsSort !== "updated_desc"),
  );
}

function resetSpecialFilters() {
  state.specialsSearch = "";
  state.specialsDescription = "";
  state.specialsFavoritesOnly = false;
  state.specialsPinFavorites = false;
  state.specialsSort = "updated_desc";
}

function getActiveSpecialFilterChips() {
  const chips = [];
  if (state.specialsDescription) {
    chips.push({label:`Workout-Typ: ${state.specialsDescription}`,action:() => {
      state.specialsDescription = '';
      renderSpecials();
    }});
  }
  if (String(state.specialsSearch || "").trim()) {
    chips.push({
      label: `Suche: ${state.specialsSearch.trim()}`,
      action: () => {
        state.specialsSearch = "";
        renderSpecials();
      },
    });
  }
  if (state.specialsFavoritesOnly) {
    chips.push({
      label: "Nur Favoriten",
      action: () => {
        state.specialsFavoritesOnly = false;
        renderSpecials();
      },
    });
  }
  if (state.specialsPinFavorites) {
    chips.push({
      label: "Favoriten zuerst",
      action: () => {
        state.specialsPinFavorites = false;
        renderSpecials();
      },
    });
  }
  if (state.specialsSort && state.specialsSort !== "updated_desc") {
    const labels = {
      updated_asc: "Älteste zuerst",
      title_asc: "Titel A-Z",
      title_desc: "Titel Z-A",
    };
    chips.push({
      label: `Sortierung: ${labels[state.specialsSort] || state.specialsSort}`,
      action: () => {
        state.specialsSort = "updated_desc";
        renderSpecials();
      },
    });
  }
  return chips;
}

function getSortedSpecials(specials) {
  const sorted = [...specials];
  sorted.sort((left, right) => {
    const leftFavorite = isSpecialFavorite(left.id);
    const rightFavorite = isSpecialFavorite(right.id);
    if (state.specialsPinFavorites && leftFavorite !== rightFavorite) {
      return leftFavorite ? -1 : 1;
    }

    switch (state.specialsSort) {
      case "updated_asc":
        return String(left.updated_at || left.created_at || "").localeCompare(String(right.updated_at || right.created_at || ""));
      case "title_asc":
        return String(left.title || "").localeCompare(String(right.title || ""), "de");
      case "title_desc":
        return String(right.title || "").localeCompare(String(left.title || ""), "de");
      case "updated_desc":
      default:
        return String(right.updated_at || right.created_at || "").localeCompare(String(left.updated_at || left.created_at || ""));
    }
  });
  return sorted;
}

function registerCampusRecentItem({ type, id, title, panel }) {
  if (!id || !title || !panel) {
    return;
  }

  const nextItems = [
    {
      type,
      id,
      title,
      panel,
      opened_at: new Date().toISOString(),
    },
    ...state.campusRecentItems.filter((item) => !(item.type === type && item.id === id)),
  ].slice(0, 8);

  state.campusRecentItems = nextItems;
  persistCampusRecentItems();
  renderCampusOverview();
}

function getMusicById(musicId) {
  return state.music.find((item) => item.id === musicId) || null;
}

function closeMusicDetailModal() {
  state.selectedMusicId = null;
  musicDetailModal?.classList.add("hidden");
}

function closeSpecialDetailModal() {
  state.selectedSpecialId = null;
  specialDetailModal?.classList.add("hidden");
}

function closeDeleteParticipantModal() {
  state.deleteParticipantContext = null;
  deleteParticipantModal?.classList.add("hidden");
}

function openDeleteParticipantModal(context) {
  state.deleteParticipantContext = context;
  if (deleteParticipantText) {
    deleteParticipantText.textContent = context?.text || "";
  }
  if (deleteParticipantConfirmBtn) {
    deleteParticipantConfirmBtn.textContent = context?.confirmLabel || "Bestätigen";
  }
  deleteParticipantModal?.classList.remove("hidden");
}

async function handleDeleteParticipantConfirm() {
  const context = state.deleteParticipantContext;
  if (!context) {
    return;
  }
  closeDeleteParticipantModal();

  if (context.mode === "exclude-session") {
    await excludeParticipantFromSingleSession(context);
  }
}

function openMusicDetailModal(musicId) {
  state.selectedMusicId = musicId;
  const music = getMusicById(musicId);
  if (music) {
    registerCampusRecentItem({ type: "music", id: music.id, title: music.title || "Musik", panel: "#musicPanel" });
  }
  musicDetailModal?.classList.remove("hidden");
  renderMusic();
  queueMusicSignedUrl(musicId);
  renderMusicDetailView();
}

function getCachedMusicSignedUrl(musicId) {
  const cached = state.musicSignedUrls[musicId];
  if (!cached || !cached.url || !cached.expiresAt) {
    return null;
  }
  if (cached.expiresAt <= Date.now() + 30_000) {
    return null;
  }
  return cached.url;
}

async function ensureMusicSignedUrl(musicId, { forceRefresh = false, download = false } = {}) {
  if (!state.supabase) {
    throw new Error("Supabase ist nicht verbunden.");
  }

  const music = getMusicById(musicId);
  if (!music?.storage_path) {
    throw new Error("Für diesen Track ist noch keine Audio-Datei hinterlegt.");
  }

  if (!download && !forceRefresh) {
    const cachedUrl = getCachedMusicSignedUrl(musicId);
    if (cachedUrl) {
      return cachedUrl;
    }
  }

  const { data, error } = await state.supabase
    .storage
    .from(MUSIC_BUCKET)
    .createSignedUrl(music.storage_path, 60 * 60, download ? { download: music.file_name || `${music.title || "track"}.mp3` } : undefined);

  if (error) {
    throw error;
  }

  const signedUrl = data?.signedUrl || null;
  if (!signedUrl) {
    throw new Error("Die Audio-Vorschau konnte nicht erzeugt werden.");
  }

  if (!download) {
    state.musicSignedUrls[musicId] = {
      url: signedUrl,
      expiresAt: Date.now() + 55 * 60 * 1000,
    };
  }

  return signedUrl;
}

async function queueMusicSignedUrl(musicId) {
  if (!musicId || state.musicUrlLoadingId === musicId || getCachedMusicSignedUrl(musicId)) {
    return;
  }

  state.musicUrlLoadingId = musicId;
  renderMusic();

  try {
    await ensureMusicSignedUrl(musicId);
  } catch (error) {
    notify(getFriendlySupabaseMessage(error, "Audio-Vorschau konnte nicht geladen werden."), true);
  } finally {
    state.musicUrlLoadingId = null;
    renderMusic();
    renderMusicDetailView();
  }
}

async function handleMusicDownload(musicId) {
  try {
    const signedUrl = await ensureMusicSignedUrl(musicId, { forceRefresh: true, download: true });
    window.open(signedUrl, "_blank", "noopener,noreferrer");
  } catch (error) {
    notify(getFriendlySupabaseMessage(error, "Download konnte nicht vorbereitet werden."), true);
  }
}

function openSpecialDetailModal(specialId) {
  state.selectedSpecialId = specialId;
  const special = getSpecialById(specialId);
  if (special) {
    registerCampusRecentItem({ type: "special", id: special.id, title: special.title || "Special", panel: "#specialsPanel" });
  }
  specialDetailModal?.classList.remove("hidden");
  renderSpecials();
  queueSpecialSignedUrl(specialId);
  renderSpecialDetailView();
}

function getCachedSpecialSignedUrl(specialId) {
  const cached = state.specialSignedUrls[specialId];
  if (!cached || !cached.url || !cached.expiresAt) {
    return null;
  }
  if (cached.expiresAt <= Date.now() + 30_000) {
    return null;
  }
  return cached.url;
}

async function ensureSpecialSignedUrl(specialId, { forceRefresh = false, download = false } = {}) {
  if (!state.supabase) {
    throw new Error("Supabase ist nicht verbunden.");
  }

  const special = getSpecialById(specialId);
  if (!special?.storage_path) {
    throw new Error("Für dieses Special ist noch keine PDF-Datei hinterlegt.");
  }

  if (!download && !forceRefresh) {
    const cachedUrl = getCachedSpecialSignedUrl(specialId);
    if (cachedUrl) {
      return cachedUrl;
    }
  }

  const { data, error } = await state.supabase
    .storage
    .from(SPECIALS_BUCKET)
    .createSignedUrl(special.storage_path, 60 * 60, download ? { download: special.file_name || `${special.title || "special"}.pdf` } : undefined);

  if (error) {
    throw error;
  }

  const signedUrl = data?.signedUrl || null;
  if (!signedUrl) {
    throw new Error("Die PDF-Vorschau konnte nicht erzeugt werden.");
  }

  if (!download) {
    state.specialSignedUrls[specialId] = {
      url: signedUrl,
      expiresAt: Date.now() + 55 * 60 * 1000,
    };
  }

  return signedUrl;
}

async function queueSpecialSignedUrl(specialId) {
  if (!specialId || state.specialUrlLoadingId === specialId || getCachedSpecialSignedUrl(specialId)) {
    return;
  }

  state.specialUrlLoadingId = specialId;
  renderSpecials();

  try {
    await ensureSpecialSignedUrl(specialId);
  } catch (error) {
    notify(getFriendlySupabaseMessage(error, "PDF-Vorschau konnte nicht geladen werden."), true);
  } finally {
    state.specialUrlLoadingId = null;
    renderSpecials();
    renderSpecialDetailView();
  }
}

async function handleSpecialDownload(specialId) {
  try {
    const special = getSpecialById(specialId);
    if (!special) {
      notify("Das gewünschte Special konnte nicht gefunden werden.", true);
      return;
    }

    const signedUrl = await ensureSpecialSignedUrl(specialId, { forceRefresh: true, download: true });
    const link = document.createElement("a");
    link.href = signedUrl;
    link.download = special.file_name || `${slugify(special.title || "special")}.pdf`;
    link.target = "_blank";
    link.rel = "noreferrer";
    document.body.appendChild(link);
    link.click();
    link.remove();
  } catch (error) {
    notify(getFriendlySupabaseMessage(error, "PDF-Download konnte nicht gestartet werden."), true);
  }
}

async function toggleSpecialFavorite(specialId) {
  if (!state.supabase || !state.session?.user?.id || !specialId) {
    return;
  }

  const isFavorite = isSpecialFavorite(specialId);

  if (isFavorite) {
    const { error } = await state.supabase
      .from("special_favorites")
      .delete()
      .eq("user_id", state.session.user.id)
      .eq("special_id", specialId);

    if (error) {
      notify(getFriendlySupabaseMessage(error, "Favorit konnte nicht entfernt werden."), true);
      return;
    }

    state.specialFavorites = state.specialFavorites.filter((entry) => entry.special_id !== specialId);
  } else {
    const { error } = await state.supabase
      .from("special_favorites")
      .insert({
        user_id: state.session.user.id,
        special_id: specialId,
      });

    if (error) {
      notify(getFriendlySupabaseMessage(error, "Favorit konnte nicht gespeichert werden."), true);
      return;
    }

    state.specialFavorites = [
      ...state.specialFavorites,
      { user_id: state.session.user.id, special_id: specialId },
    ];
  }

  renderSpecials();
  renderSpecialDetailView();
  renderCampusOverview();
}

function renderExerciseDetail() {
  if (!exerciseDetailModal || !exerciseDetailBody || !exerciseDetailTitle) {
    return;
  }

  const exercise = getExerciseById(state.selectedExerciseId);
  if (!exercise) {
    exerciseDetailModal.classList.add("hidden");
    return;
  }

  exerciseDetailTitle.textContent = exercise.title || "Übungsdetails";
  const links = [
    exercise.video_url ? `<a class="ghost" href="${escapeHtml(exercise.video_url)}" target="_blank" rel="noreferrer">Video öffnen</a>` : "",
    exercise.source_url ? `<a class="ghost" href="${escapeHtml(exercise.source_url)}" target="_blank" rel="noreferrer">Notion öffnen</a>` : "",
  ].filter(Boolean).join("");
  const bodyRegionLabel = getExerciseBodyRegionLabel(exercise);
  const movementPatternLabel = getExerciseMovementPatternLabel(exercise);
  const muscleGroupLabel = getExerciseMuscleGroupLabel(exercise);
  const equipmentLabel = getExerciseEquipmentLabel(exercise);

  const sections = [
    ["Beschreibung", exercise.description],
    ["Ablauf-Cues", exercise.coaching_cues],
    ["Technik-Cues", exercise.technique_cues],
    ["Progression", exercise.progression],
    ["Regression", exercise.regression],
    ["Häufige Fehler", exercise.common_errors],
    ["Korrektur", exercise.correction],
    ["Varianten", exercise.variants],
  ]
    .filter(([, value]) => String(value || "").trim())
    .map(([label, value]) => `
      <div class="exercise-detail-section">
        <p class="exercise-detail-label">${escapeHtml(label)}</p>
        <p class="exercise-copy">${escapeHtml(value)}</p>
      </div>
    `)
    .join("");

  exerciseDetailBody.innerHTML = `
    <div class="course-status-grid">
      ${exercise.notion_favorite ? `<span class="course-status-pill course-status-pill-warn">Notion-Favorit</span>` : ""}
      ${bodyRegionLabel ? `<span class="course-status-pill">${escapeHtml(bodyRegionLabel)}</span>` : ""}
      ${movementPatternLabel ? `<span class="course-status-pill course-status-pill-info">${escapeHtml(movementPatternLabel)}</span>` : ""}
      ${muscleGroupLabel ? `<span class="course-status-pill course-status-pill-info">${escapeHtml(muscleGroupLabel)}</span>` : ""}
      ${equipmentLabel ? `<span class="course-status-pill course-status-pill-warn">${escapeHtml(equipmentLabel)}</span>` : ""}
    </div>
    ${exercise.tags?.length ? `<div class="exercise-tag-row">${exercise.tags.map((tag) => `<span class="exercise-tag">${escapeHtml(tag)}</span>`).join("")}</div>` : ""}
    ${sections || `<p class="stat-meta">Für diese Übung sind noch keine erweiterten Details synchronisiert.</p>`}
    ${links ? `<div class="stat-card-actions exercise-actions">${links}</div>` : ""}
  `;

  exerciseDetailModal.classList.remove("hidden");
}

function renderExerciseDetailView() {
  if (!exerciseDetailModal || !exerciseDetailBody || !exerciseDetailTitle) {
    return;
  }

  const exercise = getExerciseById(state.selectedExerciseId);
  if (!exercise) {
    exerciseDetailModal.classList.add("hidden");
    return;
  }

  exerciseDetailTitle.textContent = exercise.title || "Übungsdetails";
  const links = [
    exercise.video_url ? `<a class="ghost" href="${escapeHtml(exercise.video_url)}" target="_blank" rel="noreferrer">Video öffnen</a>` : "",
    exercise.source_url ? `<a class="ghost" href="${escapeHtml(exercise.source_url)}" target="_blank" rel="noreferrer">Notion öffnen</a>` : "",
  ].filter(Boolean).join("");
  const bodyRegionLabel = getExerciseBodyRegionLabel(exercise);
  const movementPatternLabel = getExerciseMovementPatternLabel(exercise);
  const muscleGroupLabel = getExerciseMuscleGroupLabel(exercise);
  const equipmentLabel = getExerciseEquipmentLabel(exercise);
  const loadProfileLabel = getExerciseLoadProfileLabel(exercise);
  const usageContextLabel = getExerciseUsageContextLabel(exercise);
  const jointLoadLabel = getExerciseJointLoadLabel(exercise);
  const outdoorFitLabel = getExerciseOutdoorFitLabel(exercise);
  const contraindicationLabel = getExerciseContraindicationLabel(exercise);

  const sections = [
    {
      title: "Profil",
      items: [
        ["Körperbereich", bodyRegionLabel],
        ["Bewegungsmuster", movementPatternLabel],
        ["Bewegungsfamilie", exercise.movement_family],
        ["Muskelgruppe", muscleGroupLabel],
        ["Ausrüstung", equipmentLabel],
        ["Einsatzbereich", usageContextLabel],
        ["Belastung", loadProfileLabel],
        ["Gelenkbelastung", jointLoadLabel],
        ["Outdoor-Fit", outdoorFitLabel],
        ["Schwierigkeit", exercise.difficulty],
        ["Coachbarkeit", exercise.coachability],
        ["Setup-Aufwand", exercise.setup_effort],
        ["Getestet", exercise.tested ? "Ja" : ""],
      ],
    },
    {
      title: "Ausführung",
      items: [
        ["Beschreibung", exercise.description],
        ["Ablauf-Cues", exercise.coaching_cues],
        ["Technik-Cues", exercise.technique_cues],
      ],
    },
    {
      title: "Coaching",
      items: [
        ["Häufige Fehler", exercise.common_errors],
        ["Korrektur", exercise.correction],
        ["Nicht geeignet bei", contraindicationLabel],
      ],
    },
    {
      title: "Variationen",
      items: [
        ["Progression", exercise.progression],
        ["Regression", exercise.regression],
        ["Leichtere Variante", exercise.easier_variant],
        ["Schwerere Variante", exercise.harder_variant],
        ["Varianten", exercise.variants],
      ],
    },
  ].map((section) => {
    const items = section.items
        .filter(([, value]) => String(value || "").trim())
        .map(([label, value]) => `
          <div class="exercise-detail-item">
            <p class="exercise-detail-label">${escapeHtml(label)}</p>
            ${formatCampusDetailCopy(value)}
          </div>
        `)
        .join("");

    if (!items) {
      return "";
    }

    return `
      <section class="exercise-detail-card">
        <h4>${escapeHtml(section.title)}</h4>
        <div class="exercise-detail-list">
          ${items}
        </div>
      </section>
    `;
  }).filter(Boolean).join("");

  exerciseDetailBody.innerHTML = `
    <div class="exercise-detail-hero">
      <div class="course-status-grid">
        ${exercise.notion_favorite ? `<span class="course-status-pill course-status-pill-warn">Notion-Favorit</span>` : ""}
        ${bodyRegionLabel ? `<span class="course-status-pill">${escapeHtml(bodyRegionLabel)}</span>` : ""}
        ${movementPatternLabel ? `<span class="course-status-pill course-status-pill-info">${escapeHtml(movementPatternLabel)}</span>` : ""}
        ${muscleGroupLabel ? `<span class="course-status-pill course-status-pill-info">${escapeHtml(muscleGroupLabel)}</span>` : ""}
        ${equipmentLabel ? `<span class="course-status-pill course-status-pill-warn">${escapeHtml(equipmentLabel)}</span>` : ""}
      </div>
      ${exercise.tags?.length ? `<div class="exercise-tag-row">${exercise.tags.map((tag) => `<span class="exercise-tag">${escapeHtml(tag)}</span>`).join("")}</div>` : ""}
    </div>
    ${sections ? `<div class="exercise-detail-grid">${sections}</div>` : `<p class="stat-meta">Für diese Übung sind noch keine erweiterten Details synchronisiert.</p>`}
    ${links ? `<div class="stat-card-actions exercise-actions">${links}</div>` : ""}
  `;

  exerciseDetailModal.classList.remove("hidden");
}

async function toggleExerciseFavorite(exerciseId) {
  if (!state.supabase || !state.session?.user?.id) {
    return;
  }

  const favorite = state.exerciseFavorites.find((entry) => entry.exercise_id === exerciseId);
  if (favorite) {
    const { error } = await state.supabase
      .from("exercise_favorites")
      .delete()
      .eq("user_id", state.session.user.id)
      .eq("exercise_id", exerciseId);

    if (error) {
      notify(getFriendlySupabaseMessage(error, "Favorit konnte nicht entfernt werden."), true);
      return;
    }

    state.exerciseFavorites = state.exerciseFavorites.filter((entry) => entry.exercise_id !== exerciseId);
    renderExercises();
    renderExerciseDetailView();
    renderCampusOverview();
    return;
  }

  const { error } = await state.supabase
    .from("exercise_favorites")
    .insert({
      user_id: state.session.user.id,
      exercise_id: exerciseId,
    });

  if (error) {
    notify(getFriendlySupabaseMessage(error, "Favorit konnte nicht gespeichert werden."), true);
    return;
  }

  state.exerciseFavorites.unshift({ exercise_id: exerciseId });
  renderExercises();
  renderExerciseDetailView();
  renderCampusOverview();
}

function isFinisherFavorite(finisherId) {
  return state.finisherFavorites.some((entry) => entry.finisher_id === finisherId);
}

function isWarmupFavorite(warmupId) {
  return state.warmupFavorites.some((entry) => entry.warmup_id === warmupId);
}

function hasActiveFinisherFilters() {
  return Boolean(
    (state.finisherSearch || "").trim()
      || state.finisherFavoritesOnly
      || state.finisherPinFavorites
  );
}

function resetFinisherFilters() {
  state.finisherSearch = "";
  state.finisherFavoritesOnly = false;
  state.finisherPinFavorites = false;
}

function getActiveFinisherFilterChips() {
  const chips = [];
  const search = String(state.finisherSearch || "").trim();
  if (search) {
    chips.push({
      label: `Suche: ${search}`,
      action: () => {
        state.finisherSearch = "";
        renderFinishers();
      },
    });
  }
  if (state.finisherFavoritesOnly) {
    chips.push({
      label: "Nur Favoriten",
      action: () => {
        state.finisherFavoritesOnly = false;
        renderFinishers();
      },
    });
  }
  if (state.finisherPinFavorites) {
    chips.push({
      label: "Favoriten zuerst",
      action: () => {
        state.finisherPinFavorites = false;
        renderFinishers();
      },
    });
  }
  return chips;
}

function hasActiveWarmupFilters() {
  return Boolean(
    (state.warmupSearch || "").trim()
      || state.warmupFavoritesOnly
      || state.warmupPinFavorites
  );
}

function resetWarmupFilters() {
  state.warmupSearch = "";
  state.warmupFavoritesOnly = false;
  state.warmupPinFavorites = false;
}

function getActiveWarmupFilterChips() {
  const chips = [];
  const search = String(state.warmupSearch || "").trim();
  if (search) {
    chips.push({
      label: `Suche: ${search}`,
      action: () => {
        state.warmupSearch = "";
        renderWarmups();
      },
    });
  }
  if (state.warmupFavoritesOnly) {
    chips.push({
      label: "Nur Favoriten",
      action: () => {
        state.warmupFavoritesOnly = false;
        renderWarmups();
      },
    });
  }
  if (state.warmupPinFavorites) {
    chips.push({
      label: "Favoriten zuerst",
      action: () => {
        state.warmupPinFavorites = false;
        renderWarmups();
      },
    });
  }
  return chips;
}

function getSortedFinishers(finishers) {
  const favoriteIds = new Set(state.finisherFavorites.map((entry) => entry.finisher_id));
  return [...finishers].sort((left, right) => {
    if (state.finisherPinFavorites) {
      const leftFavorite = favoriteIds.has(left.id);
      const rightFavorite = favoriteIds.has(right.id);
      if (leftFavorite !== rightFavorite) {
        return leftFavorite ? -1 : 1;
      }
    }
    return String(left.title || "").localeCompare(String(right.title || ""), "de");
  });
}

function getSortedWarmups(warmups) {
  const favoriteIds = new Set(state.warmupFavorites.map((entry) => entry.warmup_id));
  return [...warmups].sort((left, right) => {
    if (state.warmupPinFavorites) {
      const leftFavorite = favoriteIds.has(left.id);
      const rightFavorite = favoriteIds.has(right.id);
      if (leftFavorite !== rightFavorite) {
        return leftFavorite ? -1 : 1;
      }
    }
    return String(left.title || "").localeCompare(String(right.title || ""), "de");
  });
}

async function toggleFinisherFavorite(finisherId) {
  if (!state.supabase || !state.session?.user?.id) {
    return;
  }

  const favorite = state.finisherFavorites.find((entry) => entry.finisher_id === finisherId);
  if (favorite) {
    const { error } = await state.supabase
      .from("finisher_favorites")
      .delete()
      .eq("user_id", state.session.user.id)
      .eq("finisher_id", finisherId);

    if (error) {
      notify(getFriendlySupabaseMessage(error, "Favorit konnte nicht entfernt werden."), true);
      return;
    }

    state.finisherFavorites = state.finisherFavorites.filter((entry) => entry.finisher_id !== finisherId);
    renderFinishers();
    renderFinisherDetailView();
    renderCampusOverview();
    return;
  }

  const { error } = await state.supabase
    .from("finisher_favorites")
    .insert({
      user_id: state.session.user.id,
      finisher_id: finisherId,
    });

  if (error) {
    notify(getFriendlySupabaseMessage(error, "Favorit konnte nicht gespeichert werden."), true);
    return;
  }

  state.finisherFavorites.unshift({ finisher_id: finisherId });
  renderFinishers();
  renderFinisherDetailView();
  renderCampusOverview();
}

async function toggleWarmupFavorite(warmupId) {
  if (!state.supabase || !state.session?.user?.id) {
    return;
  }

  const favorite = state.warmupFavorites.find((entry) => entry.warmup_id === warmupId);
  if (favorite) {
    const { error } = await state.supabase
      .from("warmup_favorites")
      .delete()
      .eq("user_id", state.session.user.id)
      .eq("warmup_id", warmupId);

    if (error) {
      notify(getFriendlySupabaseMessage(error, "Favorit konnte nicht entfernt werden."), true);
      return;
    }

    state.warmupFavorites = state.warmupFavorites.filter((entry) => entry.warmup_id !== warmupId);
    renderWarmups();
    renderWarmupDetailView();
    renderCampusOverview();
    return;
  }

  const { error } = await state.supabase
    .from("warmup_favorites")
    .insert({
      user_id: state.session.user.id,
      warmup_id: warmupId,
    });

  if (error) {
    notify(getFriendlySupabaseMessage(error, "Favorit konnte nicht gespeichert werden."), true);
    return;
  }

  state.warmupFavorites.unshift({ warmup_id: warmupId });
  renderWarmups();
  renderWarmupDetailView();
  renderCampusOverview();
}

function renderExercises() {
  if (!exerciseCards || !exerciseSyncMeta || !exerciseTableBody) {
    return;
  }
  const exerciseTable = exerciseTableBody.closest("table");
  if (exerciseTable) {
    renderExerciseTableHeader(exerciseTable);
  }

  updateExerciseFilterSelect(exerciseCategoryFilter, getExerciseFilterOptions("category"), "Alle Kategorien", state.exerciseFilters.category);
  updateExerciseFilterSelect(exerciseFocusFilter, getExerciseFilterOptions("focus"), "Alle Fokusbereiche", state.exerciseFilters.focus);
  updateExerciseFilterSelect(exerciseLevelFilter, getExerciseFilterOptions("level"), "Alle Levels", state.exerciseFilters.level);
  updateExerciseFilterSelect(exerciseEquipmentFilter, getExerciseFilterOptions("equipment"), "Alles Equipment", state.exerciseFilters.equipment);
  updateExerciseFilterSelect(exerciseTagFilter, getExerciseFilterOptions("tag"), "Alle Tags", state.exerciseFilters.tag);

  if (exerciseSearch) {
    exerciseSearch.value = state.exerciseFilters.search || "";
  }

  if (exerciseSyncBtn) {
    exerciseSyncBtn.classList.toggle("hidden", !isAdmin());
    exerciseSyncBtn.disabled = state.exerciseSyncing;
    exerciseSyncBtn.setAttribute("aria-busy", String(state.exerciseSyncing));
    exerciseSyncBtn.textContent = state.exerciseSyncing ? "Synchronisiert..." : "Jetzt mit Notion synchronisieren";
  }
  if (exerciseFavoriteFilterBtn) {
    exerciseFavoriteFilterBtn.classList.toggle("is-active", state.exerciseFavoritesOnly);
    exerciseFavoriteFilterBtn.textContent = state.exerciseFavoritesOnly ? "Alle Übungen zeigen" : "Nur Favoriten";
  }
  if (exercisePinFavoritesBtn) {
    exercisePinFavoritesBtn.classList.toggle("is-active", state.exercisePinFavorites);
    exercisePinFavoritesBtn.textContent = state.exercisePinFavorites ? "Normale Reihenfolge" : "Favoriten zuerst";
  }
  if (exerciseResetFiltersBtn) {
    exerciseResetFiltersBtn.disabled = !hasActiveExerciseFilters();
  }

  if (exerciseActiveFilters) {
    const chips = getActiveExerciseFilterChips();
    exerciseActiveFilters.innerHTML = chips.length
      ? chips
          .map((chip, index) => `
            <button type="button" class="exercise-filter-chip" data-exercise-chip="${index}">
              <span>${escapeHtml(chip.label)}</span>
              <span aria-hidden="true">×</span>
            </button>
          `)
          .join("")
      : "";
    exerciseActiveFilters.classList.toggle("hidden", !chips.length);
    exerciseActiveFilters.querySelectorAll("[data-exercise-chip]").forEach((button) => {
      button.addEventListener("click", () => {
        const chip = chips[Number(button.dataset.exerciseChip)];
        chip?.action?.();
      });
    });
  }

  const latestSync = state.exercises
    .map((exercise) => exercise.synced_at)
    .filter(Boolean)
    .sort((left, right) => String(right).localeCompare(String(left)))[0] || null;

  exerciseSyncMeta.innerHTML = `
    <h3>Sync-Status</h3>
    <p class="stat-meta">${state.exercises.length} aktive Übungen in der App.</p>
    <p class="stat-meta">${state.exerciseFavorites.length} Favoriten gespeichert.</p>
    <p class="stat-meta">${latestSync ? `Zuletzt synchronisiert: ${escapeHtml(formatDateTimeLabel(latestSync))}` : "Noch kein Sync vorhanden."}</p>
    <p class="stat-meta">${isAdmin() ? "Pflege läuft über Notion. Hier synchronisierst du und prüfst die Bibliothek." : "Pflege läuft über Notion. Hier kannst du dir Inspiration und Ideen holen."}</p>
  `;

  const exercises = getSortedExercises(getFilteredExercises());
  const favoriteExercises = state.exercises
    .filter((exercise) => isExerciseFavorite(exercise.id))
    .slice(0, 6);
  if (exerciseFavoriteShelf && exerciseFavoriteGrid) {
    exerciseFavoriteShelf.classList.toggle("hidden", !favoriteExercises.length);
    exerciseFavoriteGrid.innerHTML = favoriteExercises.map((exercise) => `
      <button type="button" class="exercise-favorite-shortcut" data-exercise-detail="${escapeHtml(exercise.id)}">
        <strong>${escapeHtml(exercise.title || "Übung")}</strong>
        <span>${escapeHtml([getExerciseBodyRegionLabel(exercise), getExerciseMovementPatternLabel(exercise)].filter(Boolean).join(" · ") || "Details öffnen")}</span>
      </button>
    `).join("");
    exerciseFavoriteGrid.querySelectorAll("[data-exercise-detail]").forEach((button) => {
      button.addEventListener("click", () => openExerciseDetailModal(button.dataset.exerciseDetail));
    });
  }
  if (!exercises.length) {
    exerciseTableBody.innerHTML = `
      <tr>
        <td colspan="5">
          <div class="empty-state">
            <p>Noch keine Übungen sichtbar. Lege zuerst den Notion-Sync an oder passe die Filter an.</p>
          </div>
        </td>
      </tr>
    `;
    exerciseCards.innerHTML = `
      <div class="empty-state">
        <p>Noch keine Übungen sichtbar. Lege zuerst den Notion-Sync an oder passe die Filter an.</p>
      </div>
    `;
    return;
  }

  exerciseTableBody.innerHTML = exercises.map((exercise) => {
    const isFavorite = isExerciseFavorite(exercise.id);
    const bodyRegionLabel = getExerciseBodyRegionLabel(exercise);
    const movementPatternLabel = getExerciseMovementPatternLabel(exercise);
    const muscleGroupLabel = getExerciseMuscleGroupLabel(exercise);
    return `
      <tr class="${isFavorite ? "exercise-row-favorite" : ""}">
        <td>
          <strong>${escapeHtml(exercise.title)}</strong>
          ${isFavorite ? `<span class="exercise-table-favorite">Favorit</span>` : ""}
          ${exercise.notion_favorite ? `<span class="exercise-table-favorite">Notion</span>` : ""}
        </td>
        <td>${escapeHtml(bodyRegionLabel || "-")}</td>
        <td>${movementPatternLabel ? `<span class="exercise-table-emphasis">${escapeHtml(movementPatternLabel)}</span>` : "-"}</td>
        <td>${escapeHtml(muscleGroupLabel || "-")}</td>
        <td>
          <div class="mini-actions table-actions">
            <button type="button" class="ghost" data-exercise-detail="${escapeHtml(exercise.id)}">Details</button>
            <button type="button" class="${isFavorite ? "primary" : "ghost"}" data-exercise-favorite="${escapeHtml(exercise.id)}">${isFavorite ? "Favorit entfernt" : "Als Favorit"}</button>
          </div>
        </td>
      </tr>
    `;
  }).join("");

  const workoutConfig = getWorkoutBuilderTemplateConfig();
  const workoutSlotOptions = Array.from({ length: workoutConfig.slots }, (_, index) => {
    const occupied = state.workoutBuilder.exerciseIds[index];
    return `<option value="${index}">Station ${index + 1}${occupied ? " · belegt" : ""}</option>`;
  }).join("");

  exerciseCards.innerHTML = exercises.map((exercise) => {
    const isFavorite = isExerciseFavorite(exercise.id);
    const bodyRegionLabel = getExerciseBodyRegionLabel(exercise);
    const movementPatternLabel = getExerciseMovementPatternLabel(exercise);
    const muscleGroupLabel = getExerciseMuscleGroupLabel(exercise);
    const visibleTags = (exercise.tags || []).slice(0, 3);
    const links = [
      exercise.video_url ? `<a class="ghost" href="${escapeHtml(exercise.video_url)}" target="_blank" rel="noreferrer">Video öffnen</a>` : "",
      exercise.source_url ? `<a class="ghost" href="${escapeHtml(exercise.source_url)}" target="_blank" rel="noreferrer">Notion öffnen</a>` : "",
    ].filter(Boolean).join("");

    return `
      <article class="exercise-card exercise-library-card ${isFavorite ? "exercise-card-favorite" : ""}">
        <div class="exercise-card-head">
          <div>
            <p class="eyebrow">${escapeHtml(bodyRegionLabel || "Übung")}</p>
            <h3>${escapeHtml(exercise.title)}</h3>
          </div>
          <div class="course-status-grid">
            ${isFavorite ? `<span class="course-status-pill course-status-pill-warn">Favorit</span>` : ""}
            ${exercise.notion_favorite ? `<span class="course-status-pill course-status-pill-info">Notion</span>` : ""}
          </div>
        </div>
        <div class="exercise-meta-grid">
          ${movementPatternLabel ? `<p><strong>Bewegung</strong><span>${escapeHtml(movementPatternLabel)}</span></p>` : ""}
          ${muscleGroupLabel ? `<p><strong>Muskelgruppe</strong><span>${escapeHtml(muscleGroupLabel)}</span></p>` : ""}
          ${getExerciseEquipmentLabel(exercise) ? `<p><strong>Equipment</strong><span>${escapeHtml(getExerciseEquipmentLabel(exercise))}</span></p>` : ""}
        </div>
        ${visibleTags.length ? `<div class="exercise-tag-row">${visibleTags.map((tag) => `<span class="exercise-tag">${escapeHtml(tag)}</span>`).join("")}</div>` : ""}
        <label class="exercise-add-control"><span>Zum Workout hinzufügen</span><select data-exercise-add-target="${escapeHtml(exercise.id)}"><option value="">Station auswählen</option>${workoutSlotOptions}</select></label>
        <div class="stat-card-actions exercise-actions">
          <button type="button" class="ghost" data-exercise-detail="${escapeHtml(exercise.id)}">Details</button>
          <button type="button" class="${isFavorite ? "primary" : "ghost"}" data-exercise-favorite="${escapeHtml(exercise.id)}">${isFavorite ? "Favorit entfernt" : "Als Favorit"}</button>
          ${links}
        </div>
      </article>
    `;
  }).join("");

  exerciseTableBody.querySelectorAll("[data-exercise-detail]").forEach((button) => {
    button.addEventListener("click", () => openExerciseDetailModal(button.dataset.exerciseDetail));
  });
  exerciseTableBody.querySelectorAll("[data-exercise-favorite]").forEach((button) => {
    button.addEventListener("click", () => {
      toggleExerciseFavorite(button.dataset.exerciseFavorite);
    });
  });
  exerciseCards.querySelectorAll("[data-exercise-detail]").forEach((button) => {
    button.addEventListener("click", () => openExerciseDetailModal(button.dataset.exerciseDetail));
  });
  exerciseCards.querySelectorAll("[data-exercise-favorite]").forEach((button) => {
    button.addEventListener("click", () => {
      toggleExerciseFavorite(button.dataset.exerciseFavorite);
    });
  });
  exerciseCards.querySelectorAll("[data-exercise-add-target]").forEach((select) => {
    select.addEventListener("change", () => {
      if (select.value === "") return;
      const slotIndex = Number(select.value);
      const exerciseId = select.dataset.exerciseAddTarget;
      if (!Number.isInteger(slotIndex) || !exerciseId) return;
      state.workoutBuilder.exerciseIds[slotIndex] = exerciseId;
      renderWorkoutBuilder();
      renderExercises();
      notify(`${getExerciseById(exerciseId)?.title || "Übung"} wurde Station ${slotIndex + 1} hinzugefügt.`);
    });
  });
}

async function handleExerciseSync() {
  if (!isAdmin()) {
    notify("Der Notion-Sync ist nur für Admins verfügbar.", true);
    return;
  }

  if (!state.session?.access_token) {
    notify("Bitte zuerst neu einloggen, damit der Sync autorisiert werden kann.", true);
    return;
  }

  state.exerciseSyncing = true;
  renderExercises();

  try {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 45000);
    const response = await fetch("/api/sync-exercises", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${state.session.access_token}`,
      },
      signal: controller.signal,
    });
    window.clearTimeout(timeoutId);

    const rawText = await response.text();
    let payload = {};
    try {
      payload = rawText ? JSON.parse(rawText) : {};
    } catch (parseError) {
      payload = { error: rawText || null };
    }
    if (!response.ok) {
      throw new Error(
        payload?.error
        || payload?.message
        || `Notion-Sync fehlgeschlagen (${response.status}).`,
      );
    }

    await refreshVisibleData({ context: "Exercise sync refresh", silent: true });
    notify(payload?.message || `${payload?.synced || 0} Übungen wurden synchronisiert.`);
  } catch (error) {
    if (error?.name === "AbortError") {
      notify("Der Notion-Sync dauert zu lange. Bitte Vercel-Logs prüfen oder den Sync später erneut starten.", true);
    } else {
      notify(error.message || "Notion-Sync fehlgeschlagen.", true);
    }
  } finally {
    state.exerciseSyncing = false;
    renderExercises();
  }
}

function getFilteredFinishers() {
  const searchNeedle = String(state.finisherSearch || "").trim().toLowerCase();
  const favoriteIds = new Set(state.finisherFavorites.map((entry) => entry.finisher_id));

  return state.finishers.filter((finisher) => {
    if (state.finisherFavoritesOnly && !favoriteIds.has(finisher.id)) {
      return false;
    }

    if (!searchNeedle) {
      return true;
    }

    const haystack = [
      finisher.title,
      getFinisherTypeLabel(finisher),
      getFinisherIntensityLabel(finisher),
      getFinisherDurationLabel(finisher),
      getFinisherEquipmentLabel(finisher),
      finisher.format,
      finisher.group_size,
      finisher.scaling,
      finisher.outdoor_suitable ? "outdoor ja" : "",
      finisher.coaching_cues,
      finisher.description,
      ...getFinisherFocusAreas(finisher),
      ...(finisher.tags || []),
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();

    return haystack.includes(searchNeedle);
  });
}

function renderFinisherDetailView() {
  if (!finisherDetailModal || !finisherDetailBody || !finisherDetailTitle) {
    return;
  }

  const finisher = getFinisherById(state.selectedFinisherId);
  if (!finisher) {
    finisherDetailModal.classList.add("hidden");
    return;
  }

  finisherDetailTitle.textContent = finisher.title || "Finisher-Details";
  const links = [
    finisher.video_url ? `<a class="ghost" href="${escapeHtml(finisher.video_url)}" target="_blank" rel="noreferrer">Video öffnen</a>` : "",
    finisher.source_url ? `<a class="ghost" href="${escapeHtml(finisher.source_url)}" target="_blank" rel="noreferrer">Notion öffnen</a>` : "",
  ].filter(Boolean).join("");
  const isFavorite = isFinisherFavorite(finisher.id);
  const finisherTypeLabel = getFinisherTypeLabel(finisher);
  const intensityLabel = getFinisherIntensityLabel(finisher);
  const durationLabel = getFinisherDurationLabel(finisher);
  const equipmentLabel = getFinisherEquipmentLabel(finisher);
  const focusAreas = getFinisherFocusAreas(finisher);

  finisherDetailBody.innerHTML = `
    <div class="exercise-detail-hero">
      <div class="course-status-grid">
        ${isFavorite ? `<span class="course-status-pill course-status-pill-warn">Favorit</span>` : ""}
        ${finisher.notion_favorite ? `<span class="course-status-pill course-status-pill-info">Notion-Favorit</span>` : ""}
        ${finisher.outdoor_suitable ? `<span class="course-status-pill">Outdoor geeignet</span>` : ""}
        ${finisherTypeLabel ? `<span class="course-status-pill">${escapeHtml(finisherTypeLabel)}</span>` : ""}
        ${intensityLabel ? `<span class="course-status-pill course-status-pill-info">${escapeHtml(intensityLabel)}</span>` : ""}
        ${durationLabel ? `<span class="course-status-pill course-status-pill-warn">${escapeHtml(durationLabel)}</span>` : ""}
        ${equipmentLabel ? `<span class="course-status-pill">${escapeHtml(equipmentLabel)}</span>` : ""}
      </div>
      ${focusAreas.length ? `<div class="exercise-tag-row">${focusAreas.map((tag) => `<span class="exercise-tag">${escapeHtml(tag)}</span>`).join("")}</div>` : ""}
    </div>
    <div class="exercise-detail-grid">
      ${(finisherTypeLabel || intensityLabel || durationLabel || equipmentLabel || finisher.format || finisher.group_size || finisher.scaling || finisher.outdoor_suitable) ? `
        <section class="exercise-detail-card">
          <h4>Profil</h4>
          <div class="exercise-meta-grid">
            ${finisherTypeLabel ? `<p><strong>Typ</strong><span>${escapeHtml(finisherTypeLabel)}</span></p>` : ""}
            ${intensityLabel ? `<p><strong>Intensität</strong><span>${escapeHtml(intensityLabel)}</span></p>` : ""}
            ${durationLabel ? `<p><strong>Dauer</strong><span>${escapeHtml(durationLabel)}</span></p>` : ""}
            ${equipmentLabel ? `<p><strong>Ausrüstung</strong><span>${escapeHtml(equipmentLabel)}</span></p>` : ""}
            ${finisher.format ? `<p><strong>Format</strong><span>${escapeHtml(finisher.format)}</span></p>` : ""}
            ${finisher.group_size ? `<p><strong>Gruppengröße</strong><span>${escapeHtml(finisher.group_size)}</span></p>` : ""}
            ${finisher.scaling ? `<p><strong>Skalierung</strong><span>${escapeHtml(finisher.scaling)}</span></p>` : ""}
            <p><strong>Outdoor</strong><span>${finisher.outdoor_suitable ? "Ja" : "Nein"}</span></p>
          </div>
        </section>
      ` : ""}
      ${String(finisher.description || "").trim() ? `
        <section class="exercise-detail-card">
          <h4>Beschreibung</h4>
          <div class="exercise-detail-list">
            <div class="exercise-detail-item">
              ${formatCampusDetailCopy(finisher.description)}
            </div>
          </div>
        </section>
      ` : ""}
      ${String(finisher.coaching_cues || "").trim() ? `
        <section class="exercise-detail-card">
          <h4>Coaching</h4>
          <div class="exercise-detail-list">
            <div class="exercise-detail-item">
              ${formatCampusDetailCopy(finisher.coaching_cues)}
            </div>
          </div>
        </section>
      ` : ""}
    </div>
    <div class="stat-card-actions exercise-actions">
      <button type="button" class="${isFavorite ? "primary" : "ghost"}" data-finisher-detail-favorite="${escapeHtml(finisher.id)}">${isFavorite ? "Favorit entfernt" : "Als Favorit"}</button>
      ${links}
    </div>
  `;

  renderWorkoutLibraryActionIcons(finisherDetailBody,'finisher');
  finisherDetailBody.querySelectorAll("[data-finisher-detail-favorite]").forEach((button) => {
    button.addEventListener("click", () => toggleFinisherFavorite(button.dataset.finisherDetailFavorite));
  });

  finisherDetailModal.classList.remove("hidden");
}

function getFilteredWarmups() {
  const searchNeedle = String(state.warmupSearch || "").trim().toLowerCase();
  const favoriteIds = new Set(state.warmupFavorites.map((entry) => entry.warmup_id));

  return state.warmups.filter((warmup) => {
    if (state.warmupFavoritesOnly && !favoriteIds.has(warmup.id)) {
      return false;
    }

    if (!searchNeedle) {
      return true;
    }

    const haystack = [
      warmup.title,
      warmup.description,
      getWarmupTypeLabel(warmup),
      getWarmupIntensityLabel(warmup),
      getWarmupDurationLabel(warmup),
      getWarmupEquipmentLabel(warmup),
      warmup.complexity,
      warmup.space_requirement,
      warmup.participant_count,
      warmup.coaching_cues,
      ...getWarmupFocusAreas(warmup),
      ...getWarmupGoalTags(warmup),
      ...getWarmupWeatherTags(warmup),
      ...(warmup.tags || []),
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();

    return haystack.includes(searchNeedle);
  });
}

function renderWarmupDetailView() {
  if (!warmupDetailModal || !warmupDetailBody || !warmupDetailTitle) {
    return;
  }

  const warmup = getWarmupById(state.selectedWarmupId);
  if (!warmup) {
    warmupDetailModal.classList.add("hidden");
    return;
  }

  warmupDetailTitle.textContent = warmup.title || "Warm-Up-Details";
  const links = [
    warmup.video_url ? `<a class="ghost" href="${escapeHtml(warmup.video_url)}" target="_blank" rel="noreferrer">Video öffnen</a>` : "",
    warmup.source_url ? `<a class="ghost" href="${escapeHtml(warmup.source_url)}" target="_blank" rel="noreferrer">Notion öffnen</a>` : "",
  ].filter(Boolean).join("");
  const isFavorite = isWarmupFavorite(warmup.id);
  const warmupTypeLabel = getWarmupTypeLabel(warmup);
  const intensityLabel = getWarmupIntensityLabel(warmup);
  const durationLabel = getWarmupDurationLabel(warmup);
  const equipmentLabel = getWarmupEquipmentLabel(warmup);
  const focusAreas = getWarmupFocusAreas(warmup);
  const goalTags = getWarmupGoalTags(warmup);
  const weatherTags = getWarmupWeatherTags(warmup);
  const allTags = Array.from(new Set([...focusAreas, ...goalTags, ...weatherTags]));

  warmupDetailBody.innerHTML = `
    <div class="exercise-detail-hero">
      <div class="course-status-grid">
        ${isFavorite ? `<span class="course-status-pill course-status-pill-warn">Favorit</span>` : ""}
        ${warmupTypeLabel ? `<span class="course-status-pill">${escapeHtml(warmupTypeLabel)}</span>` : ""}
        ${intensityLabel ? `<span class="course-status-pill course-status-pill-info">${escapeHtml(intensityLabel)}</span>` : ""}
        ${durationLabel ? `<span class="course-status-pill course-status-pill-warn">${escapeHtml(durationLabel)}</span>` : ""}
        ${equipmentLabel ? `<span class="course-status-pill">${escapeHtml(equipmentLabel)}</span>` : ""}
      </div>
      ${allTags.length ? `<div class="exercise-tag-row">${allTags.map((tag) => `<span class="exercise-tag">${escapeHtml(tag)}</span>`).join("")}</div>` : ""}
    </div>
    <div class="exercise-detail-grid">
      ${(warmupTypeLabel || intensityLabel || durationLabel || equipmentLabel || warmup.complexity || warmup.space_requirement || warmup.participant_count) ? `
        <section class="exercise-detail-card">
          <h4>Profil</h4>
          <div class="exercise-meta-grid">
            ${warmupTypeLabel ? `<p><strong>Typ</strong><span>${escapeHtml(warmupTypeLabel)}</span></p>` : ""}
            ${intensityLabel ? `<p><strong>Intensität</strong><span>${escapeHtml(intensityLabel)}</span></p>` : ""}
            ${durationLabel ? `<p><strong>Dauer</strong><span>${escapeHtml(durationLabel)}</span></p>` : ""}
            ${equipmentLabel ? `<p><strong>Equipment</strong><span>${escapeHtml(equipmentLabel)}</span></p>` : ""}
            ${warmup.complexity ? `<p><strong>Komplexität</strong><span>${escapeHtml(warmup.complexity)}</span></p>` : ""}
            ${warmup.space_requirement ? `<p><strong>Platzbedarf</strong><span>${escapeHtml(warmup.space_requirement)}</span></p>` : ""}
            ${warmup.participant_count ? `<p><strong>Teilnehmerzahl</strong><span>${escapeHtml(warmup.participant_count)}</span></p>` : ""}
          </div>
        </section>
      ` : ""}
      ${String(warmup.description || "").trim() ? `
        <section class="exercise-detail-card">
          <h4>Beschreibung</h4>
          <div class="exercise-detail-list">
            <div class="exercise-detail-item">
              ${formatCampusDetailCopy(warmup.description)}
            </div>
          </div>
        </section>
      ` : ""}
      ${goalTags.length ? `
        <section class="exercise-detail-card">
          <h4>Ziel</h4>
          <div class="exercise-tag-row">${goalTags.map((tag) => `<span class="exercise-tag">${escapeHtml(tag)}</span>`).join("")}</div>
        </section>
      ` : ""}
      ${weatherTags.length ? `
        <section class="exercise-detail-card">
          <h4>Wetter-Fit</h4>
          <div class="exercise-tag-row">${weatherTags.map((tag) => `<span class="exercise-tag">${escapeHtml(tag)}</span>`).join("")}</div>
        </section>
      ` : ""}
      ${String(warmup.coaching_cues || "").trim() ? `
        <section class="exercise-detail-card">
          <h4>Coaching</h4>
          <div class="exercise-detail-list">
            <div class="exercise-detail-item">
              ${formatCampusDetailCopy(warmup.coaching_cues)}
            </div>
          </div>
        </section>
      ` : ""}
    </div>
    <div class="stat-card-actions exercise-actions">
      <button type="button" class="${isFavorite ? "primary" : "ghost"}" data-warmup-detail-favorite="${escapeHtml(warmup.id)}">${isFavorite ? "Favorit entfernt" : "Als Favorit"}</button>
      ${links}
    </div>
  `;

  renderWorkoutLibraryActionIcons(warmupDetailBody,'warmup');
  warmupDetailBody.querySelectorAll("[data-warmup-detail-favorite]").forEach((button) => {
    button.addEventListener("click", () => toggleWarmupFavorite(button.dataset.warmupDetailFavorite));
  });

  warmupDetailModal.classList.remove("hidden");
}

function renderCampusOverview() {
  if (!campusOverviewGrid) {
    return;
  }

  if (campusSearch) {
    campusSearch.value = state.campusSearch || "";
  }
  if (campusSaveSearchBtn) {
    campusSaveSearchBtn.disabled = !String(state.campusSearch || "").trim();
  }
  if (campusResetSearchBtn) {
    campusResetSearchBtn.disabled = !String(state.campusSearch || "").trim() && state.campusSearchType === "all";
  }

  const latestExerciseSync = state.exercises.map((item) => item.synced_at).filter(Boolean).sort((a, b) => String(b).localeCompare(String(a)))[0] || null;
  const latestFinisherSync = state.finishers.map((item) => item.synced_at).filter(Boolean).sort((a, b) => String(b).localeCompare(String(a)))[0] || null;
  const latestWarmupSync = state.warmups.map((item) => item.synced_at).filter(Boolean).sort((a, b) => String(b).localeCompare(String(a)))[0] || null;
  const latestMusicUpdate = state.music.map((item) => item.updated_at || item.created_at).filter(Boolean).sort((a, b) => String(b).localeCompare(String(a)))[0] || null;
  const latestSpecialUpdate = state.specials.map((item) => item.updated_at || item.created_at).filter(Boolean).sort((a, b) => String(b).localeCompare(String(a)))[0] || null;

  const cards = [
    {
      eyebrow: "CAMPUS",
      title: "Workout Builder",
      count: state.workoutBuilder.exerciseIds.filter(Boolean).length,
      favorites: state.savedWorkouts.length,
      favoritesLabel: "gespeichert",
      sync: state.workoutBuilder.title ? `Aktiv: ${state.workoutBuilder.title}` : "Noch kein Workout zusammengestellt",
      panel: "#workoutBuilderPanel",
      copy: "Baue aus Warm-Up, sieben Übungen und einem Finisher direkt einen exportierbaren Zirkel."
    },
    {
      eyebrow: "CAMPUS",
      title: "Übungen",
      count: state.exercises.length,
      favorites: state.exerciseFavorites.length,
      sync: latestExerciseSync,
      panel: "#exercisePanel",
      copy: "Strukturierte Übungsbibliothek mit Filtern, Details und Favoriten."
    },
    {
      eyebrow: "CAMPUS",
      title: "Finisher",
      count: state.finishers.length,
      favorites: state.finisherFavorites.length,
      sync: latestFinisherSync,
      panel: "#finisherPanel",
      copy: "Abschlussblöcke mit schneller Suche, Favoriten und direktem Notion-Abgleich."
    },
    {
      eyebrow: "CAMPUS",
      title: "Warm-Up",
      count: state.warmups.length,
      favorites: state.warmupFavorites.length,
      sync: latestWarmupSync,
      panel: "#warmupPanel",
      copy: "Kompakte Warm-Up-Sammlung für schnelle Trainer-Inspiration im Alltag."
    },
    {
      eyebrow: "CAMPUS",
      title: "Musik",
      count: state.music.length,
      favorites: 0,
      sync: latestMusicUpdate,
      panel: "#musicPanel",
      copy: "Tracks und Playbacks für Trainer mit Vorschau, Details und Download."
    },
    {
      eyebrow: "CAMPUS",
      title: "Specials",
      count: state.specials.length,
      favorites: state.specialFavorites.length,
      sync: latestSpecialUpdate,
      panel: "#specialsPanel",
      copy: "Besondere Trainingsspecials als PDF mit Vorschau, Details und Download."
    },
  ];

  campusOverviewGrid.innerHTML = cards.map((card) => `
    <article class="stat-card campus-card">
      <p class="eyebrow">${escapeHtml(card.eyebrow)}</p>
      <h3>${escapeHtml(card.title)}</h3>
      <p class="stat-value">${escapeHtml(String(card.count))}</p>
      <p class="stat-meta">${escapeHtml(card.copy)}</p>
      <div class="course-status-grid">
        <span class="course-status-pill">${escapeHtml(`${card.favorites} ${card.favoritesLabel || "Favoriten"}`)}</span>
        <span class="course-status-pill course-status-pill-info">${card.sync ? `Sync: ${escapeHtml(formatDateTimeLabel(card.sync))}` : "Noch kein Sync"}</span>
      </div>
      <div class="stat-card-actions campus-card-actions">
        <button type="button" class="ghost" data-campus-open="${escapeHtml(card.panel)}">Öffnen</button>
      </div>
    </article>
  `).join("");

  campusOverviewGrid.querySelectorAll("[data-campus-open]").forEach((button) => {
    button.addEventListener("click", () => setActiveSection(button.dataset.campusOpen));
  });

  if (campusSearchResults) {
    const results = getCampusSearchResults();
    campusSearchResults.innerHTML = results.length
      ? results.map((result) => `
          <article class="stat-card campus-card">
            <p class="eyebrow">CAMPUS-Suche</p>
            <h3>${escapeHtml(result.title || "Eintrag")}</h3>
            <p class="stat-meta">${escapeHtml(result.meta || "Direkter Treffer")}</p>
            <div class="stat-card-actions campus-card-actions">
              <button type="button" class="ghost" data-campus-result="${escapeHtml(result.id)}" data-campus-result-type="${escapeHtml(result.type)}">Öffnen</button>
            </div>
          </article>
        `).join("")
      : (String(state.campusSearch || "").trim()
        ? `<article class="stat-card campus-card"><h3>Keine Treffer</h3><p class="stat-meta">Für deine CAMPUS-Suche wurde aktuell nichts gefunden.</p></article>`
        : "");

    campusSearchResults.querySelectorAll("[data-campus-result]").forEach((button) => {
      button.addEventListener("click", () => {
        const type = button.dataset.campusResultType;
        const id = button.dataset.campusResult;
        const panelMap = {
          exercise: "#exercisePanel",
          finisher: "#finisherPanel",
          warmup: "#warmupPanel",
          music: "#musicPanel",
          special: "#specialsPanel",
        };
        openCampusResult({ type, id, panel: panelMap[type] });
      });
    });
  }

  if (campusActiveFilters) {
    const chips = [
      {
        label: "Alle",
        active: state.campusSearchType === "all",
        action: () => {
          state.campusSearchType = "all";
          renderCampusOverview();
        },
      },
      {
        label: "Übungen",
        active: state.campusSearchType === "exercise",
        action: () => {
          state.campusSearchType = "exercise";
          renderCampusOverview();
        },
      },
      {
        label: "Finisher",
        active: state.campusSearchType === "finisher",
        action: () => {
          state.campusSearchType = "finisher";
          renderCampusOverview();
        },
      },
      {
        label: "Warm-Ups",
        active: state.campusSearchType === "warmup",
        action: () => {
          state.campusSearchType = "warmup";
          renderCampusOverview();
        },
      },
      {
        label: "Musik",
        active: state.campusSearchType === "music",
        action: () => {
          state.campusSearchType = "music";
          renderCampusOverview();
        },
      },
      {
        label: "Specials",
        active: state.campusSearchType === "special",
        action: () => {
          state.campusSearchType = "special";
          renderCampusOverview();
        },
      },
      ...getActiveCampusFilterChips().map((chip) => ({ ...chip, removable: true })),
    ];

    campusActiveFilters.innerHTML = chips.map((chip, index) => `
      <button type="button" class="exercise-filter-chip${chip.active ? " is-active" : ""}" data-campus-chip="${index}">
        <span>${escapeHtml(chip.label)}</span>
        ${chip.removable ? '<span aria-hidden="true">×</span>' : ""}
      </button>
    `).join("");

    campusActiveFilters.querySelectorAll("[data-campus-chip]").forEach((button) => {
      button.addEventListener("click", () => {
        chips[Number(button.dataset.campusChip)]?.action?.();
      });
    });
  }

  if (campusSavedSearches) {
    const saved = state.campusSavedSearches || [];
    campusSavedSearches.innerHTML = saved.length
      ? saved.map((entry, index) => `
          <button type="button" class="exercise-filter-chip" data-campus-saved="${index}">
            <span>${escapeHtml(entry.query)}</span>
            <span class="exercise-copy-muted">${escapeHtml(getCampusTypeLabel(entry.type || "all"))}</span>
          </button>
          <button type="button" class="exercise-filter-chip" data-campus-saved-remove="${index}">
            <span>Gespeicherte Suche entfernen</span>
            <span aria-hidden="true">×</span>
          </button>
        `).join("")
      : "";
    campusSavedSearches.classList.toggle("hidden", !saved.length);

    campusSavedSearches.querySelectorAll("[data-campus-saved]").forEach((button) => {
      button.addEventListener("click", () => {
        applyCampusSavedSearch(saved[Number(button.dataset.campusSaved)]);
      });
    });
    campusSavedSearches.querySelectorAll("[data-campus-saved-remove]").forEach((button) => {
      button.addEventListener("click", () => {
        removeCampusSavedSearch(Number(button.dataset.campusSavedRemove));
      });
    });
  }

  if (!campusRecentGrid) {
    return;
  }

  const recentItems = state.campusRecentItems || [];
  campusRecentGrid.innerHTML = `
    <article class="stat-card campus-recent-card">
      <p class="eyebrow">CAMPUS</p>
      <h3>Schnell weiterarbeiten</h3>
      ${recentItems.length ? `
        <div class="campus-recent-list">
          ${recentItems.map((item) => `
            <button type="button" class="campus-recent-item ghost" data-campus-open="${escapeHtml(item.panel)}" data-campus-recent-type="${escapeHtml(item.type)}" data-campus-recent-id="${escapeHtml(item.id)}">
              <strong>${escapeHtml(item.title || "Eintrag")}</strong>
              <span class="stat-meta">${escapeHtml(formatCampusRecentMeta(item))}</span>
            </button>
          `).join("")}
        </div>
      ` : `<p class="stat-meta">Öffne Details in einer Bibliothek, dann tauchen sie hier als Schnellzugriff auf.</p>`}
    </article>
  `;

  campusRecentGrid.querySelectorAll("[data-campus-recent-id]").forEach((button) => {
    button.addEventListener("click", () => {
      const panel = button.dataset.campusOpen;
      const type = button.dataset.campusRecentType;
      const id = button.dataset.campusRecentId;
      setActiveSection(panel);
      if (type === "exercise") {
        openExerciseDetailModal(id);
      } else if (type === "finisher") {
        openFinisherDetailModal(id);
      } else if (type === "warmup") {
        openWarmupDetailModal(id);
      } else if (type === "music") {
        openMusicDetailModal(id);
      } else if (type === "special") {
        openSpecialDetailModal(id);
      }
    });
  });
}

function updateWorkoutBuilderField(field, value) {
  state.workoutBuilder = {
    ...state.workoutBuilder,
    [field]: value,
  };
  renderCampusOverview();
  renderWorkoutBuilder();
}

function getWorkoutBuilderTemplateConfig(template = state.workoutBuilder.template) {
  if (template === "tabata") {
    return {
      template: "tabata",
      slots: 14,
      stationCount: 7,
      title: "7 Tabata-Stationen",
      meta: "Wähle für jede der 7 Stationen zwei Übungen aus.",
      previewLabel: "Tabata",
      exportLabel: "Tabata",
    };
  }

  return {
    template: "circuit",
    slots: 7,
    stationCount: 7,
    title: "7 Stationen Zirkel",
    meta: "Wähle genau sieben Übungen für den Circuit aus.",
    previewLabel: "Zirkel",
    exportLabel: "Zirkeltraining",
  };
}

function updateWorkoutBuilderTemplate(template) {
  const nextTemplate = template === "tabata" ? "tabata" : "circuit";
  state.workoutBuilder = {
    ...state.workoutBuilder,
    template: nextTemplate,
    exerciseIds: Array.from({ length: 14 }, () => ""),
  };
  renderCampusOverview();
  renderWorkoutBuilder();
}

function updateWorkoutBuilderExercise(index, value) {
  const exerciseIds = [...state.workoutBuilder.exerciseIds];
  exerciseIds[index] = value;
  state.workoutBuilder = {
    ...state.workoutBuilder,
    exerciseIds,
  };
  renderCampusOverview();
  renderWorkoutBuilder();
}

function resetWorkoutBuilder() {
  state.workoutBuilder = {
    template: "circuit",
    title: "",
    focus: "",
    duration: "",
    notes: "",
    warmupId: "",
    finisherId: "",
    exerciseIds: Array.from({ length: 14 }, () => ""),
  };
  renderCampusOverview();
  renderWorkoutBuilder();
}

function buildWorkoutSnapshot() {
  return {
    id: `workout-${Date.now()}`,
    saved_at: new Date().toISOString(),
    template: state.workoutBuilder.template,
    title: String(state.workoutBuilder.title || "").trim() || "BEATFIELD Workout",
    focus: String(state.workoutBuilder.focus || "").trim(),
    duration: String(state.workoutBuilder.duration || "").trim(),
    notes: String(state.workoutBuilder.notes || "").trim(),
    warmupId: state.workoutBuilder.warmupId || "",
    finisherId: state.workoutBuilder.finisherId || "",
    exerciseIds: [...state.workoutBuilder.exerciseIds],
  };
}

function buildSavedWorkoutSignature(workout) {
  return JSON.stringify({
    template: workout?.template === "tabata" ? "tabata" : "circuit",
    title: String(workout?.title || "").trim(),
    focus: String(workout?.focus || "").trim(),
    duration: String(workout?.duration || "").trim(),
    notes: String(workout?.notes || "").trim(),
    warmupId: workout?.warmupId || "",
    finisherId: workout?.finisherId || "",
    exerciseIds: Array.isArray(workout?.exerciseIds) ? workout.exerciseIds.filter(Boolean) : [],
  });
}

function buildSavedWorkoutPayload(workout) {
  return {
    title: String(workout?.title || "").trim() || "BEATFIELD Workout",
    template: workout?.template === "tabata" ? "tabata" : "circuit",
    focus: String(workout?.focus || "").trim() || null,
    duration: String(workout?.duration || "").trim() || null,
    notes: String(workout?.notes || "").trim() || null,
    warmup_id: workout?.warmupId || null,
    finisher_id: workout?.finisherId || null,
    exercise_ids: Array.isArray(workout?.exerciseIds) ? workout.exerciseIds.filter(Boolean) : [],
  };
}

function mapSavedWorkoutRow(row) {
  return {
    id: row.id,
    saved_at: row.updated_at || row.created_at || new Date().toISOString(),
    template: row.template === "tabata" ? "tabata" : "circuit",
    title: row.title || "BEATFIELD Workout",
    focus: row.focus || "",
    duration: row.duration || "",
    notes: row.notes || "",
    warmupId: row.warmup_id || "",
    finisherId: row.finisher_id || "",
    exerciseIds: Array.isArray(row.exercise_ids)
      ? [...row.exercise_ids, ...Array.from({ length: Math.max(0, 14 - row.exercise_ids.length) }, () => "")]
      : Array.from({ length: 14 }, () => ""),
  };
}

function mergeSavedWorkoutCollections(primary, secondary) {
  const merged = [];
  const seen = new Set();
  [...primary, ...secondary].forEach((entry) => {
    const signature = buildSavedWorkoutSignature(entry);
    if (seen.has(signature)) {
      return;
    }
    seen.add(signature);
    merged.push(entry);
  });
  return merged
    .sort((left, right) => String(right.saved_at || "").localeCompare(String(left.saved_at || "")))
    .slice(0, 24);
}

async function syncLocalSavedWorkoutsToSupabase(remoteSavedWorkouts = []) {
  if (!state.supabase || !state.session?.user?.id || state.isOffline) {
    return mergeSavedWorkoutCollections(remoteSavedWorkouts, loadSavedWorkouts());
  }

  const localSavedWorkouts = loadSavedWorkouts().filter((entry) => String(entry.id || "").startsWith("workout-"));
  if (!localSavedWorkouts.length) {
    return remoteSavedWorkouts;
  }

  const remoteSignatures = new Set(remoteSavedWorkouts.map((entry) => buildSavedWorkoutSignature(entry)));
  const workoutsToInsert = localSavedWorkouts.filter((entry) => !remoteSignatures.has(buildSavedWorkoutSignature(entry)));
  if (!workoutsToInsert.length) {
    return mergeSavedWorkoutCollections(remoteSavedWorkouts, []);
  }

  const insertResult = await state.supabase
    .from("campus_workouts")
    .insert(workoutsToInsert.map((entry) => buildSavedWorkoutPayload(entry)))
    .select("id, user_id, title, template, focus, duration, notes, warmup_id, finisher_id, exercise_ids, created_at, updated_at");

  if (insertResult.error) {
    notify(getFriendlySupabaseMessage(insertResult.error, "Lokale Workouts konnten nicht in die App übernommen werden."), true);
    return mergeSavedWorkoutCollections(remoteSavedWorkouts, localSavedWorkouts);
  }

  const insertedRows = (insertResult.data || []).map(mapSavedWorkoutRow);
  return mergeSavedWorkoutCollections(insertedRows, remoteSavedWorkouts);
}

async function saveCurrentWorkout() {
  const selection = validateWorkoutBuilderSelection();
  if (!selection) {
    return;
  }

  const snapshot = buildWorkoutSnapshot();
  if (!state.supabase || !state.session?.user?.id || state.isOffline) {
    state.savedWorkouts = mergeSavedWorkoutCollections([snapshot], state.savedWorkouts);
    persistSavedWorkouts();
    renderCampusOverview();
    renderWorkoutBuilder();
    notify(`Workout "${snapshot.title}" wurde lokal gespeichert.`);
    return;
  }

  const insertResult = await state.supabase
    .from("campus_workouts")
    .insert(buildSavedWorkoutPayload(snapshot))
    .select("id, user_id, title, template, focus, duration, notes, warmup_id, finisher_id, exercise_ids, created_at, updated_at")
    .single();

  if (insertResult.error) {
    notify(getFriendlySupabaseMessage(insertResult.error, "Workout konnte nicht gespeichert werden."), true);
    return;
  }

  const savedWorkout = mapSavedWorkoutRow(insertResult.data);
  state.savedWorkouts = mergeSavedWorkoutCollections([savedWorkout], state.savedWorkouts);
  persistSavedWorkouts();
  renderCampusOverview();
  renderWorkoutBuilder();
  notify(`Workout "${savedWorkout.title}" wurde gespeichert.`);
}

function applySavedWorkout(workoutId) {
  const workout = state.savedWorkouts.find((entry) => entry.id === workoutId) || null;
  if (!workout) {
    notify("Das gespeicherte Workout konnte nicht gefunden werden.", true);
    return;
  }

  state.workoutBuilder = {
    template: workout.template === "tabata" ? "tabata" : "circuit",
    title: workout.title || "",
    focus: workout.focus || "",
    duration: workout.duration || "",
    notes: workout.notes || "",
    warmupId: workout.warmupId || "",
    finisherId: workout.finisherId || "",
    exerciseIds: Array.isArray(workout.exerciseIds)
      ? [...workout.exerciseIds, ...Array.from({ length: Math.max(0, 14 - workout.exerciseIds.length) }, () => "")]
      : Array.from({ length: 14 }, () => ""),
  };
  renderCampusOverview();
  renderWorkoutBuilder();
  notify(`Workout "${workout.title || "BEATFIELD Workout"}" wurde geladen.`);
}

async function deleteSavedWorkout(workoutId) {
  const workout = state.savedWorkouts.find((entry) => entry.id === workoutId) || null;
  if (!workout) {
    return;
  }

  if (String(workout.id || "").startsWith("workout-") || !state.supabase || !state.session?.user?.id || state.isOffline) {
    state.savedWorkouts = state.savedWorkouts.filter((entry) => entry.id !== workoutId);
    persistSavedWorkouts();
    renderCampusOverview();
    renderWorkoutBuilder();
    notify(`Workout "${workout.title || "BEATFIELD Workout"}" wurde entfernt.`);
    return;
  }

  const deleteResult = await state.supabase
    .from("campus_workouts")
    .delete()
    .eq("id", workoutId)
    .eq("user_id", state.session.user.id);

  if (deleteResult.error) {
    notify(getFriendlySupabaseMessage(deleteResult.error, "Workout konnte nicht gelöscht werden."), true);
    return;
  }

  state.savedWorkouts = state.savedWorkouts.filter((entry) => entry.id !== workoutId);
  persistSavedWorkouts();
  renderCampusOverview();
  renderWorkoutBuilder();
  notify(`Workout "${workout.title || "BEATFIELD Workout"}" wurde entfernt.`);
}

function getWorkoutBuilderSelection() {
  const config = getWorkoutBuilderTemplateConfig();
  const selectedWarmup = getWarmupById(state.workoutBuilder.warmupId);
  const selectedFinisher = getFinisherById(state.workoutBuilder.finisherId);
  const exerciseIds = state.workoutBuilder.exerciseIds.slice(0, config.slots);
  const selectedExercises = exerciseIds
    .map((exerciseId, index) => ({
      station: index + 1,
      slot: index,
      item: getExerciseById(exerciseId),
    }))
    .filter((entry) => entry.item);

  const groupedStations = Array.from({ length: config.stationCount }, (_, index) => {
    if (config.template === "tabata") {
      const firstSlot = index * 2;
      const secondSlot = firstSlot + 1;
      return {
        station: index + 1,
        items: [
          getExerciseById(exerciseIds[firstSlot]),
          getExerciseById(exerciseIds[secondSlot]),
        ],
      };
    }

    return {
      station: index + 1,
      items: [getExerciseById(exerciseIds[index])],
    };
  });

  return {
    template: config.template,
    templateTitle: config.exportLabel,
    title: String(state.workoutBuilder.title || "").trim() || "BEATFIELD Workout Builder",
    focus: String(state.workoutBuilder.focus || "").trim(),
    duration: String(state.workoutBuilder.duration || "").trim(),
    notes: String(state.workoutBuilder.notes || "").trim(),
    warmup: selectedWarmup || null,
    exercises: selectedExercises,
    groupedStations,
    finisher: selectedFinisher || null,
  };
}

function validateWorkoutBuilderSelection() {
  const config = getWorkoutBuilderTemplateConfig();
  const exerciseIds = state.workoutBuilder.exerciseIds.slice(0, config.slots);
  const missingStations = exerciseIds
    .map((exerciseId, index) => (!exerciseId ? index + 1 : null))
    .filter(Boolean);

  if (!state.workoutBuilder.warmupId) {
    notify("Bitte zuerst ein Warm-Up auswählen.", true);
    return null;
  }
  if (missingStations.length) {
    notify(`Bitte alle 7 Stationen belegen. Es fehlen: ${missingStations.join(", ")}.`, true);
    return null;
  }
  const uniqueExerciseIds = new Set(exerciseIds.filter(Boolean));
  if (uniqueExerciseIds.size !== exerciseIds.filter(Boolean).length) {
    notify(config.template === "tabata" ? "Bitte jede Übung im Tabata nur einmal verwenden." : "Bitte jede Übung nur einmal im Zirkel verwenden.", true);
    return null;
  }
  if (!state.workoutBuilder.finisherId) {
    notify("Bitte einen Finisher auswählen.", true);
    return null;
  }
  const selection = getWorkoutBuilderSelection();
  if (!selection.warmup || selection.exercises.length !== config.slots || !selection.finisher) {
    notify("Das Workout konnte nicht vollständig aus den Bibliotheken aufgebaut werden.", true);
    return null;
  }
  return selection;
}

let previousGeneratedWorkout = null;
let generatorEquipment = null;
let workoutPreviewMode = 'map';
let workoutCreationMode = 'quick';

function renderWorkoutCreationMode() {
  const quick = workoutCreationMode === 'quick';
  document.querySelector('#workoutQuickPanel').hidden = !quick;
  document.querySelector('#workoutBuilderForm .workout-stations').hidden = quick;
  document.querySelector('#workoutTemplateSelect').closest('label').hidden = quick;
  document.querySelector('#workoutEditorEyebrow').textContent = quick ? '2 · Ergänzen' : '1 · Selbst zusammenstellen';
  document.querySelector('#workoutEditorHeading').textContent = quick ? 'Workout vervollständigen' : 'Dein Workout, Station für Station';
  document.querySelector('#workoutEditorHint').textContent = quick
    ? 'Titel, Warm-Up und Finisher ergänzen. Die belegten Stationen findest du in der Vorschau darunter.'
    : 'Wähle Zirkel oder Tabata und belege jede Station selbst. Dein aktueller Entwurf bleibt beim Wechsel erhalten.';
  document.querySelectorAll('[data-workout-mode][aria-pressed]').forEach(button => button.setAttribute('aria-pressed',String(button.dataset.workoutMode === workoutCreationMode)));
}
document.querySelectorAll('[data-workout-mode]').forEach(button => {
  button.addEventListener('click', () => {
    workoutCreationMode = button.dataset.workoutMode === 'manual' ? 'manual' : 'quick';
    renderWorkoutCreationMode();
    if (button.closest('#workoutQuickPanel')) document.querySelector('#workoutEditorHeading').scrollIntoView({behavior:'smooth',block:'start'});
  });
});

function renderCircuitGenerator() {
  const container = document.querySelector('#circuitEquipment');
  if (!container) return;
  const equipment = circuitEquipment(state.exercises);
  container.innerHTML = equipment.map(item => `<label><input type="checkbox" value="${escapeHtml(item)}"${generatorEquipment === null || generatorEquipment.includes(item) ? ' checked' : ''}><span>${escapeHtml(item)}</span></label>`).join('');
  container.onchange = () => { generatorEquipment = [...container.querySelectorAll('input:checked')].map(input => input.value); };
  const level = document.querySelector('#circuitLevel');
  const hasDifficulty = state.exercises.some(e => e.difficulty);
  level.disabled = !hasDifficulty;
  if (!hasDifficulty) level.value = 'all';
  document.querySelector('#circuitLevelHint').textContent = hasDifficulty
    ? 'Bei einem Level-Filter werden nur Übungen mit hinterlegtem Schwierigkeitsgrad berücksichtigt.'
    : 'Alle Level · In der Bibliothek sind noch keine Schwierigkeitsgrade hinterlegt.';
  document.querySelector('#circuitGenerateBtn').disabled = !state.exercises.length;
}

document.querySelector('#circuitGenerateBtn')?.addEventListener('click', () => {
  const result = generateCircuit(state.exercises, {
    equipment: generatorEquipment === null ? circuitEquipment(state.exercises) : generatorEquipment,
    level: document.querySelector('#circuitLevel').value,
    previousIds: state.workoutBuilder.exerciseIds,
  });
  const message = document.querySelector('#circuitGeneratorMessage');
  if (result.error) { message.textContent = result.error; return; }
  previousGeneratedWorkout = {...state.workoutBuilder, exerciseIds:[...state.workoutBuilder.exerciseIds]};
  state.workoutBuilder = {...state.workoutBuilder, template:'circuit',
    exerciseIds:[...result.stations.map(station => station.exercise.id), ...Array(7).fill('')]};
  renderCampusOverview();
  renderWorkoutBuilder();
  message.textContent = 'Zirkel erstellt. Ergänze unten Warm-Up und Finisher. Über „Stationen selbst bearbeiten“ kannst du einzelne Übungen ändern.';
  document.querySelector('#circuitUndoBtn').hidden = false;
});
document.querySelector('#circuitUndoBtn')?.addEventListener('click', () => {
  if (!previousGeneratedWorkout) return;
  state.workoutBuilder = previousGeneratedWorkout;
  previousGeneratedWorkout = null;
  renderCampusOverview(); renderWorkoutBuilder();
  document.querySelector('#circuitUndoBtn').hidden = true;
  document.querySelector('#circuitGeneratorMessage').textContent = 'Vorheriger Entwurf wiederhergestellt.';
});

function renderWorkoutBuilder() {
  if (!workoutBuilderPanel || !workoutPreviewBody) {
    return;
  }

  const config = getWorkoutBuilderTemplateConfig();

  renderCircuitGenerator();

  renderWorkoutCreationMode();

  if (workoutTemplateSelect) {
    workoutTemplateSelect.value = config.template;
  }
  if (workoutStationsTitle) {
    workoutStationsTitle.textContent = config.title;
  }
  if (workoutStationsMeta) {
    workoutStationsMeta.textContent = config.meta;
  }
  const workoutStationProgress = document.querySelector("#workoutStationProgress");
  if (workoutStationProgress) {
    const selectedCount = state.workoutBuilder.exerciseIds.slice(0, config.slots).filter(Boolean).length;
    workoutStationProgress.textContent = `${selectedCount} von ${config.slots} belegt`;
  }

  if (workoutTitleInput) {
    workoutTitleInput.value = state.workoutBuilder.title || "";
  }
  if (workoutFocusInput) {
    workoutFocusInput.value = state.workoutBuilder.focus || "";
  }
  if (workoutDurationInput) {
    workoutDurationInput.value = state.workoutBuilder.duration || "";
  }
  if (workoutNotesInput) {
    workoutNotesInput.value = state.workoutBuilder.notes || "";
  }
  if (workoutSaveBtn) {
    workoutSaveBtn.textContent = "Workout speichern";
  }

  if (workoutWarmupSelect) {
    workoutWarmupSelect.innerHTML = `
      <option value="">Bitte wählen</option>
      ${state.warmups.map((warmup) => `<option value="${escapeHtml(warmup.id)}"${warmup.id === state.workoutBuilder.warmupId ? " selected" : ""}>${escapeHtml(warmup.title || "Ohne Titel")}${getWarmupDurationLabel(warmup) ? ` • ${escapeHtml(getWarmupDurationLabel(warmup))}` : ""}</option>`).join("")}
    `;
  }

  if (workoutFinisherSelect) {
    workoutFinisherSelect.innerHTML = `
      <option value="">Bitte wählen</option>
      ${state.finishers.map((finisher) => `<option value="${escapeHtml(finisher.id)}"${finisher.id === state.workoutBuilder.finisherId ? " selected" : ""}>${escapeHtml(finisher.title || "Ohne Titel")}${getFinisherDurationLabel(finisher) ? ` • ${escapeHtml(getFinisherDurationLabel(finisher))}` : ""}</option>`).join("")}
    `;
  }

  if (workoutExerciseSelects) {
    if (config.template === "tabata") {
      workoutExerciseSelects.innerHTML = Array.from({ length: config.stationCount }, (_, stationIndex) => {
        const firstSlot = stationIndex * 2;
        const secondSlot = firstSlot + 1;
        return `
          <div class="workout-station-card${state.workoutBuilder.exerciseIds[firstSlot] || state.workoutBuilder.exerciseIds[secondSlot] ? " is-filled" : ""}">
            <p class="eyebrow">Station ${stationIndex + 1}</p>
            <label class="workout-station-field">
              <span>Übung A</span>
              <select data-workout-station="${firstSlot}">
                <option value="">Bitte wählen</option>
                ${state.exercises.map((exercise) => `<option value="${escapeHtml(exercise.id)}"${exercise.id === state.workoutBuilder.exerciseIds[firstSlot] ? " selected" : ""}>${escapeHtml(exercise.title || "Ohne Titel")}${exercise.focus ? ` • ${escapeHtml(exercise.focus)}` : ""}</option>`).join("")}
              </select>
            </label>
            <label class="workout-station-field">
              <span>Übung B</span>
              <select data-workout-station="${secondSlot}">
                <option value="">Bitte wählen</option>
                ${state.exercises.map((exercise) => `<option value="${escapeHtml(exercise.id)}"${exercise.id === state.workoutBuilder.exerciseIds[secondSlot] ? " selected" : ""}>${escapeHtml(exercise.title || "Ohne Titel")}${exercise.focus ? ` • ${escapeHtml(exercise.focus)}` : ""}</option>`).join("")}
              </select>
            </label>
          </div>
        `;
      }).join("");
    } else {
      workoutExerciseSelects.innerHTML = Array.from({ length: config.stationCount }, (_, index) => `
        <label class="workout-station-field${state.workoutBuilder.exerciseIds[index] ? " is-filled" : ""}">
          <span>Station ${index + 1}</span>
          <select data-workout-station="${index}">
            <option value="">Bitte wählen</option>
            ${state.exercises.map((exercise) => `<option value="${escapeHtml(exercise.id)}"${exercise.id === state.workoutBuilder.exerciseIds[index] ? " selected" : ""}>${escapeHtml(exercise.title || "Ohne Titel")}${exercise.focus ? ` • ${escapeHtml(exercise.focus)}` : ""}</option>`).join("")}
          </select>
        </label>
      `).join("");
    }

    workoutExerciseSelects.querySelectorAll("[data-workout-station]").forEach((select) => {
      select.addEventListener("change", () => {
        updateWorkoutBuilderExercise(Number(select.dataset.workoutStation), select.value || "");
      });
    });
  }

  const selection = getWorkoutBuilderSelection();
  if (workoutPreviewTitle) {
    workoutPreviewTitle.textContent = selection.title || "Workout-Vorschau";
  }

  const stationRows = selection.groupedStations.map((group) => {
    if (selection.template === "tabata") {
      const [exerciseA, exerciseB] = group.items;
      return `
        <div class="workout-preview-item${!exerciseA || !exerciseB ? " is-empty" : ""}">
          <div class="workout-preview-station-copy">
            <p class="exercise-detail-label">Station ${group.station}</p>
            <div class="workout-preview-pair">
              <div>
                <strong>${escapeHtml(exerciseA?.title || "Übung A fehlt")}</strong>
                <p class="stat-meta">${exerciseA ? escapeHtml([exerciseA.category, exerciseA.focus, exerciseA.level].filter(Boolean).join(" • ") || "Übung") : "Noch nicht belegt"}</p>
              </div>
              <div>
                <strong>${escapeHtml(exerciseB?.title || "Übung B fehlt")}</strong>
                <p class="stat-meta">${exerciseB ? escapeHtml([exerciseB.category, exerciseB.focus, exerciseB.level].filter(Boolean).join(" • ") || "Übung") : "Noch nicht belegt"}</p>
              </div>
            </div>
          </div>
          <div class="mini-actions">
            ${exerciseA ? `<button type="button" class="ghost" data-workout-exercise-detail="${escapeHtml(exerciseA.id)}">A Details</button>` : ""}
            ${exerciseB ? `<button type="button" class="ghost" data-workout-exercise-detail="${escapeHtml(exerciseB.id)}">B Details</button>` : ""}
          </div>
        </div>
      `;
    }

    const exercise = group.items[0];
    if (!exercise) {
      return `
        <div class="workout-preview-item is-empty">
          <div>
            <p class="exercise-detail-label">Station ${group.station}</p>
            <p class="exercise-copy-muted">Noch nicht belegt</p>
          </div>
        </div>
      `;
    }
    return `
      <div class="workout-preview-item">
        <div>
          <p class="exercise-detail-label">Station ${group.station}</p>
          <strong>${escapeHtml(exercise.title || "Ohne Titel")}</strong>
          <p class="stat-meta">${escapeHtml([exercise.category, exercise.focus, exercise.level].filter(Boolean).join(" • ") || "Übung")}</p>
        </div>
        <div class="mini-actions">
          <button type="button" class="ghost" data-workout-exercise-detail="${escapeHtml(exercise.id)}">Details</button>
        </div>
      </div>
    `;
  }).join("");

  workoutPreviewBody.innerHTML = `
    <div class="workout-preview-meta">
      ${selection.focus ? `<span class="course-status-pill">${escapeHtml(selection.focus)}</span>` : ""}
      ${selection.duration ? `<span class="course-status-pill course-status-pill-info">${escapeHtml(selection.duration)}</span>` : ""}
      <span class="course-status-pill">${escapeHtml(selection.templateTitle)}</span>
      <span class="course-status-pill course-status-pill-warn">${selection.exercises.length}/${config.slots} Übungen gewählt</span>
    </div>
    <div class="workout-preview-section">
      <div class="workout-preview-head">
        <div>
          <p class="eyebrow">Warm-Up</p>
          <h4>${escapeHtml(selection.warmup?.title || "Noch nicht gewählt")}</h4>
          <p class="stat-meta">${selection.warmup ? escapeHtml([getWarmupTypeLabel(selection.warmup), getWarmupIntensityLabel(selection.warmup), getWarmupDurationLabel(selection.warmup)].filter(Boolean).join(" • ") || "Warm-Up") : "Wähle ein Warm-Up für den Einstieg."}</p>
        </div>
        ${selection.warmup ? `<button type="button" class="ghost" data-workout-warmup-detail="${escapeHtml(selection.warmup.id)}">Details</button>` : ""}
      </div>
    </div>
    <div class="workout-preview-section">
      <div class="workout-preview-head">
        <div>
          <p class="eyebrow">${escapeHtml(selection.templateTitle)}</p>
          <h4>${escapeHtml(config.title)}</h4>
        </div>
      </div>
      ${selection.template === 'circuit' ? `<div class="workout-preview-switch" role="group" aria-label="Stationsansicht"><button type="button" data-workout-view="map" aria-pressed="${workoutPreviewMode === 'map'}">Zirkelgrafik</button><button type="button" data-workout-view="list" aria-pressed="${workoutPreviewMode === 'list'}">Stationsliste</button></div><div${workoutPreviewMode !== 'map' ? ' hidden' : ''} class="workout-map-view">${renderCircuitMap(selection)}</div>` : ''}
      <div class="workout-preview-list"${selection.template === 'circuit' && workoutPreviewMode !== 'list' ? ' hidden' : ''}>${stationRows}</div>
    </div>
    <div class="workout-preview-section">
      <div class="workout-preview-head">
        <div>
          <p class="eyebrow">Finisher</p>
          <h4>${escapeHtml(selection.finisher?.title || "Noch nicht gewählt")}</h4>
          <p class="stat-meta">${selection.finisher ? escapeHtml([getFinisherTypeLabel(selection.finisher), getFinisherIntensityLabel(selection.finisher), getFinisherDurationLabel(selection.finisher)].filter(Boolean).join(" • ") || "Finisher") : "Wähle einen Finisher für den Abschluss."}</p>
        </div>
        ${selection.finisher ? `<button type="button" class="ghost" data-workout-finisher-detail="${escapeHtml(selection.finisher.id)}">Details</button>` : ""}
      </div>
    </div>
    <div class="workout-preview-section">
      <div class="workout-preview-head">
        <div>
          <p class="eyebrow">Coach-Notiz</p>
          <p class="exercise-copy">${selection.notes ? escapeHtml(selection.notes) : "Noch keine zusätzliche Coach-Notiz hinterlegt."}</p>
        </div>
      </div>
    </div>
  `;

  workoutPreviewBody.querySelectorAll('[data-workout-view]').forEach(button => {
    button.addEventListener('click', () => {
      workoutPreviewMode = button.dataset.workoutView === 'list' ? 'list' : 'map';
      renderWorkoutBuilder();
      workoutPreviewBody.querySelector(`[data-workout-view="${workoutPreviewMode}"]`)?.focus({preventScroll:true});
    });
  });
  workoutPreviewBody.querySelectorAll("[data-workout-warmup-detail]").forEach((button) => {
    button.addEventListener("click", () => openWarmupDetailModal(button.dataset.workoutWarmupDetail));
  });
  workoutPreviewBody.querySelectorAll("[data-workout-exercise-detail]").forEach((button) => {
    button.addEventListener("click", () => openExerciseDetailModal(button.dataset.workoutExerciseDetail));
  });
  workoutPreviewBody.querySelectorAll("[data-workout-finisher-detail]").forEach((button) => {
    button.addEventListener("click", () => openFinisherDetailModal(button.dataset.workoutFinisherDetail));
  });

  if (workoutSavedList) {
    const savedWorkouts = state.savedWorkouts || [];
    workoutSavedList.innerHTML = savedWorkouts.length
      ? `
        <div class="panel-heading">
          <div>
            <p class="eyebrow">Gespeichert</p>
            <h3>Workouts wiederverwenden</h3>
          </div>
        </div>
        <div class="stack">
          ${savedWorkouts.map((workout) => `
            <div class="list-row">
              <div>
                <strong>${escapeHtml(workout.title || "BEATFIELD Workout")}</strong>
                <div class="stat-meta">${escapeHtml([
                  workout.template === "tabata" ? "Tabata" : "Zirkeltraining",
                  workout.focus || null,
                  workout.duration || null,
                  workout.saved_at ? `gespeichert am ${formatDateTimeLabel(workout.saved_at)}` : null,
                ].filter(Boolean).join(" | "))}</div>
              </div>
              <div class="mini-actions">
                <button type="button" class="ghost" data-workout-load="${escapeHtml(workout.id)}">Laden</button>
                <button type="button" class="danger" data-workout-delete="${escapeHtml(workout.id)}">Löschen</button>
              </div>
            </div>
          `).join("")}
        </div>
      `
      : `
        <div>
          <p class="eyebrow">Gespeichert</p>
          <h3>Workouts wiederverwenden</h3>
          <p class="stat-meta">Hier erscheinen gespeicherte Zirkel- und Tabata-Workouts, die Trainer später wieder laden können.</p>
        </div>
      `;

    workoutSavedList.querySelectorAll("[data-workout-load]").forEach((button) => {
      button.addEventListener("click", () => applySavedWorkout(button.dataset.workoutLoad));
    });
    workoutSavedList.querySelectorAll("[data-workout-delete]").forEach((button) => {
      button.addEventListener("click", () => deleteSavedWorkout(button.dataset.workoutDelete));
    });
  }
}

function buildWorkoutPrintHtml(selection) {
  const stationMarkup = selection.template === "tabata"
    ? selection.groupedStations.map((group) => `
      <tr>
        <td>${group.station}</td>
        <td>${escapeHtml(group.items[0]?.title || "-")}</td>
        <td>${escapeHtml(group.items[1]?.title || "-")}</td>
        <td>${escapeHtml(group.items[0]?.focus || group.items[1]?.focus || "-")}</td>
        <td>${escapeHtml(group.items[0]?.level || group.items[1]?.level || "-")}</td>
      </tr>
    `).join("")
    : selection.groupedStations.map((group) => `
      <tr>
        <td>${group.station}</td>
        <td>${escapeHtml(group.items[0]?.title || "-")}</td>
        <td>${escapeHtml(group.items[0]?.category || "-")}</td>
        <td>${escapeHtml(group.items[0]?.focus || "-")}</td>
        <td>${escapeHtml(group.items[0]?.level || "-")}</td>
      </tr>
    `).join("");

  return `<!doctype html>
  <html lang="de">
    <head>
      <meta charset="utf-8">
      <title>${escapeHtml(selection.title)}</title>
      <style>
        body { font-family: Arial, sans-serif; color: #111; margin: 32px; }
        h1, h2, h3, h4, p { margin: 0; }
        .meta { margin: 12px 0 24px; color: #555; font-size: 14px; }
        .section { margin-top: 24px; }
        .card { border: 1px solid #d7d7d7; border-radius: 12px; padding: 16px; margin-top: 10px; }
        table { width: 100%; border-collapse: collapse; margin-top: 12px; }
        th, td { border: 1px solid #d7d7d7; padding: 10px; text-align: left; font-size: 14px; }
        th { background: #f3f4f4; }
      </style>
    </head>
    <body>
      <h1>${escapeHtml(selection.title)}</h1>
      <p class="meta">${escapeHtml([selection.focus, selection.duration, new Date().toLocaleDateString("de-DE")].filter(Boolean).join(" • "))}</p>
      <div class="section">
        <h3>Warm-Up</h3>
        <div class="card">
          <strong>${escapeHtml(selection.warmup.title || "Ohne Titel")}</strong>
          <p>${escapeHtml(selection.warmup.description || [getWarmupTypeLabel(selection.warmup), getWarmupIntensityLabel(selection.warmup), getWarmupDurationLabel(selection.warmup), getWarmupEquipmentLabel(selection.warmup)].filter(Boolean).join(" • ") || "")}</p>
        </div>
      </div>
      <div class="section">
        <h3>${escapeHtml(selection.template === "tabata" ? "7 Stationen Tabata" : "7 Stationen Zirkel")}</h3>
        <table>
          <thead>
            ${selection.template === "tabata"
              ? "<tr><th>Station</th><th>Übung A</th><th>Übung B</th><th>Fokus</th><th>Level / Dauer</th></tr>"
              : "<tr><th>Station</th><th>Übung</th><th>Körperbereich</th><th>Bewegungsmuster</th><th>Muskelgruppe</th></tr>"}
          </thead>
          <tbody>${stationMarkup}</tbody>
        </table>
      </div>
      <div class="section">
        <h3>Finisher</h3>
        <div class="card">
          <strong>${escapeHtml(selection.finisher.title || "Ohne Titel")}</strong>
          <p>${escapeHtml(selection.finisher.description || [getFinisherTypeLabel(selection.finisher), getFinisherIntensityLabel(selection.finisher), getFinisherDurationLabel(selection.finisher), getFinisherEquipmentLabel(selection.finisher)].filter(Boolean).join(" • ") || "")}</p>
        </div>
      </div>
      <div class="section">
        <h3>Coach-Notiz</h3>
        <div class="card">
          <p>${escapeHtml(selection.notes || "Keine zusätzliche Coach-Notiz hinterlegt.")}</p>
        </div>
      </div>
    </body>
  </html>`;
}

function handleWorkoutPdfExport() {
  const selection = validateWorkoutBuilderSelection();
  if (!selection) {
    return;
  }

  const blob = new Blob([buildWorkoutPrintHtml(selection)], { type: "text/html;charset=utf-8;" });
  const printUrl = URL.createObjectURL(blob);
  const printWindow = window.open(printUrl, "_blank", "noopener,noreferrer,width=1024,height=900");
  if (!printWindow) {
    URL.revokeObjectURL(printUrl);
    notify("Die PDF-Druckansicht konnte nicht geöffnet werden. Bitte Pop-ups erlauben.", true);
    return;
  }

  const cleanupPrintUrl = () => {
    window.setTimeout(() => URL.revokeObjectURL(printUrl), 60000);
  };

  printWindow.addEventListener("load", () => {
    try {
      printWindow.focus();
      window.setTimeout(() => {
        try {
          printWindow.print();
        } finally {
          cleanupPrintUrl();
        }
      }, 350);
    } catch (error) {
      cleanupPrintUrl();
      notify("Die PDF-Druckansicht wurde geöffnet. Bitte im neuen Tab manuell drucken oder als PDF speichern.", false);
    }
  }, { once: true });

  notify(`Workout "${selection.title}" wird für den PDF-Export vorbereitet.`);
}

function handleWorkoutExcelExport() {
  const selection = validateWorkoutBuilderSelection();
  if (!selection) {
    return;
  }

  const rows = [
    ["Bereich", "Titel", "Kategorie", "Fokus", "Level / Dauer", "Equipment", "Beschreibung"],
    ["Warm-Up", selection.warmup.title || "", getWarmupTypeLabel(selection.warmup), getWarmupIntensityLabel(selection.warmup), getWarmupDurationLabel(selection.warmup), getWarmupEquipmentLabel(selection.warmup), selection.warmup.description || ""],
    ...(selection.template === "tabata"
      ? selection.groupedStations.map((group) => [
          `Station ${group.station}`,
          `${group.items[0]?.title || ""} / ${group.items[1]?.title || ""}`,
          "",
          group.items[0]?.focus || group.items[1]?.focus || "",
          group.items[0]?.level || group.items[1]?.level || "",
          [group.items[0]?.equipment, group.items[1]?.equipment].filter(Boolean).join(" / "),
          [group.items[0]?.description, group.items[1]?.description].filter(Boolean).join(" | "),
        ])
      : selection.groupedStations.map((group) => [
          `Station ${group.station}`,
          group.items[0]?.title || "",
          group.items[0]?.category || "",
          group.items[0]?.focus || "",
          group.items[0]?.level || "",
          group.items[0]?.equipment || "",
          group.items[0]?.description || "",
        ])),
    ["Finisher", selection.finisher.title || "", getFinisherTypeLabel(selection.finisher), getFinisherIntensityLabel(selection.finisher), getFinisherDurationLabel(selection.finisher), getFinisherEquipmentLabel(selection.finisher), selection.finisher.description || ""],
    ["Coach-Notiz", selection.notes || "", "", "", "", "", ""],
  ];

  const workbookHtml = `
    <html xmlns:o="urn:schemas-microsoft-com:office:office"
          xmlns:x="urn:schemas-microsoft-com:office:excel"
          xmlns="http://www.w3.org/TR/REC-html40">
      <head>
        <meta charset="utf-8">
      </head>
      <body>
        <table>
          ${rows.map((row) => `<tr>${row.map((value) => `<td>${escapeHtml(value)}</td>`).join("")}</tr>`).join("")}
        </table>
      </body>
    </html>
  `;
  downloadBlob(`${slugify(selection.title || "workout") || "workout"}-builder.xls`, new Blob([workbookHtml], { type: "application/vnd.ms-excel;charset=utf-8;" }));
  notify(`Workout "${selection.title}" wurde als Excel exportiert.`);
}

function getFilteredSpecials() {
  const searchNeedle = String(state.specialsSearch || "").trim().toLowerCase();
  const descriptionNeedle = normalizeSpecialDescription(state.specialsDescription);
  return state.specials.filter((special) => {
    if (descriptionNeedle && normalizeSpecialDescription(special.description) !== descriptionNeedle) return false;
    if (!searchNeedle) {
      return true;
    }

    const haystack = [
      special.title,
      special.description,
      special.file_name,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();

    return haystack.includes(searchNeedle);
  });
}

function getFilteredMusic() {
  const searchNeedle = String(state.musicSearch || "").trim().toLowerCase();
  return state.music.filter((item) => {
    if (!searchNeedle) {
      return true;
    }

    const haystack = [
      item.title,
      item.description,
      item.file_name,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();

    return haystack.includes(searchNeedle);
  });
}

function getCampusSearchResults() {
  const needle = String(state.campusSearch || "").trim().toLowerCase();
  if (!needle) {
    return [];
  }

  const buckets = [
    ...state.exercises.map((item) => ({ type: "exercise", id: item.id, title: item.title, meta: [getExerciseBodyRegionLabel(item), getExerciseMovementPatternLabel(item), getExerciseMuscleGroupLabel(item)].filter(Boolean).join(" • "), panel: "#exercisePanel", search: [item.title, getExerciseBodyRegionLabel(item), getExerciseMovementPatternLabel(item), getExerciseMuscleGroupLabel(item), getExerciseLoadProfileLabel(item), getExerciseUsageContextLabel(item), getExerciseEquipmentLabel(item), item.description, item.coaching_cues, item.technique_cues].filter(Boolean).join(" ") })),
    ...state.finishers.map((item) => ({
      type: "finisher",
      id: item.id,
      title: item.title,
      meta: [getFinisherTypeLabel(item), getFinisherIntensityLabel(item), getFinisherDurationLabel(item)].filter(Boolean).join(" • "),
      panel: "#finisherPanel",
      search: [
        item.title,
        getFinisherTypeLabel(item),
        getFinisherIntensityLabel(item),
        getFinisherDurationLabel(item),
        item.format,
        item.group_size,
        item.scaling,
        ...(getFinisherFocusAreas(item) || []),
        item.description,
      ].filter(Boolean).join(" "),
    })),
    ...state.warmups.map((item) => ({
      type: "warmup",
      id: item.id,
      title: item.title,
      meta: [getWarmupTypeLabel(item), getWarmupIntensityLabel(item), getWarmupDurationLabel(item)].filter(Boolean).join(" • "),
      panel: "#warmupPanel",
      search: [
        item.title,
        getWarmupTypeLabel(item),
        getWarmupIntensityLabel(item),
        getWarmupDurationLabel(item),
        getWarmupEquipmentLabel(item),
        item.complexity,
        item.space_requirement,
        item.participant_count,
        ...getWarmupFocusAreas(item),
        ...getWarmupGoalTags(item),
        ...getWarmupWeatherTags(item),
        item.description,
      ].filter(Boolean).join(" "),
    })),
    ...state.music.map((item) => ({ type: "music", id: item.id, title: item.title, meta: [item.file_name, formatFileSize(item.file_size)].filter(Boolean).join(" • "), panel: "#musicPanel", search: [item.title, item.file_name, item.description].filter(Boolean).join(" ") })),
    ...state.specials.map((item) => ({ type: "special", id: item.id, title: item.title, meta: [item.file_name, formatFileSize(item.file_size)].filter(Boolean).join(" • "), panel: "#specialsPanel", search: [item.title, item.file_name, item.description].filter(Boolean).join(" ") })),
  ];

  return buckets
    .filter((entry) => (state.campusSearchType === "all" || entry.type === state.campusSearchType))
    .filter((entry) => entry.search.toLowerCase().includes(needle))
    .slice(0, 12);
}

function openCampusResult(result) {
  setActiveSection(result.panel);
  if (result.type === "exercise") {
    openExerciseDetailModal(result.id);
  } else if (result.type === "finisher") {
    openFinisherDetailModal(result.id);
  } else if (result.type === "warmup") {
    openWarmupDetailModal(result.id);
  } else if (result.type === "music") {
    openMusicDetailModal(result.id);
  } else if (result.type === "special") {
    openSpecialDetailModal(result.id);
  }
}

function getCampusTypeLabel(type) {
  return {
    all: "Alle",
    exercise: "Übungen",
    finisher: "Finisher",
    warmup: "Warm-Ups",
    music: "Musik",
    special: "Specials",
  }[type] || type;
}

function getActiveCampusFilterChips() {
  const chips = [];
  const search = String(state.campusSearch || "").trim();
  if (search) {
    chips.push({
      label: `Suche: ${search}`,
      action: () => {
        state.campusSearch = "";
        renderCampusOverview();
      },
    });
  }
  if (state.campusSearchType !== "all") {
    chips.push({
      label: `Bereich: ${getCampusTypeLabel(state.campusSearchType)}`,
      action: () => {
        state.campusSearchType = "all";
        renderCampusOverview();
      },
    });
  }
  return chips;
}

function resetCampusSearch() {
  state.campusSearch = "";
  state.campusSearchType = "all";
}

function applyCampusSavedSearch(entry) {
  state.campusSearch = entry?.query || "";
  state.campusSearchType = entry?.type || "all";
  renderCampusOverview();
}

function removeCampusSavedSearch(index) {
  state.campusSavedSearches = state.campusSavedSearches.filter((_, itemIndex) => itemIndex !== index);
  persistCampusSavedSearches();
  renderCampusOverview();
}

function handleCampusSaveSearch() {
  const query = String(state.campusSearch || "").trim();
  if (!query) {
    notify("Bitte zuerst einen Suchbegriff für CAMPUS eingeben.", true);
    return;
  }

  const entry = {
    query,
    type: state.campusSearchType || "all",
    saved_at: new Date().toISOString(),
  };

  state.campusSavedSearches = [
    entry,
    ...state.campusSavedSearches.filter((item) => !(item.query === entry.query && item.type === entry.type)),
  ].slice(0, 12);

  persistCampusSavedSearches();
  renderCampusOverview();
  notify(`CAMPUS-Suche "${query}" wurde gespeichert.`);
}

function resetSpecialForm() {
  state.editingSpecialId = null;
  specialsUploadForm?.reset();
  specialsCancelEditBtn?.classList.add("hidden");
  if (specialsUploadBtn) {
    specialsUploadBtn.textContent = "PDF hochladen";
  }
}

function openSpecialEditForm(specialId) {
  const special = getSpecialById(specialId);
  if (!special || !specialsUploadForm) {
    return;
  }
  state.editingSpecialId = special.id;
  specialsUploadForm.elements.specialId.value = special.id;
  specialsUploadForm.elements.title.value = special.title || "";
  specialsUploadForm.elements.description.value = special.description || "";
  if (specialsFileInput) {
    specialsFileInput.value = "";
  }
  specialsCancelEditBtn?.classList.remove("hidden");
  if (specialsUploadBtn) {
    specialsUploadBtn.textContent = "Special speichern";
  }
}

async function handleSpecialDelete(specialId) {
  const special = getSpecialById(specialId);
  if (!special || !isAdmin() || !state.supabase) {
    return;
  }
  const confirmed = window.confirm(`Soll "${special.title}" wirklich gelöscht werden?`);
  if (!confirmed) {
    return;
  }

  const deleteDbResult = await state.supabase.from("campus_specials").delete().eq("id", special.id);
  if (deleteDbResult.error) {
    notify(getFriendlySupabaseMessage(deleteDbResult.error, "Special konnte nicht gelöscht werden."), true);
    return;
  }

  await state.supabase.storage.from(SPECIALS_BUCKET).remove([special.storage_path]);
  if (state.selectedSpecialId === special.id) {
    state.selectedSpecialId = null;
  }
  state.specialSignedUrls[special.id] = null;
  await refreshVisibleData({ context: "Special delete refresh", silent: true });
  resetSpecialForm();
  renderSpecials();
  closeSpecialDetailModal();
  notify(`Special "${special.title}" wurde gelöscht.`);
}

function normalizeSpecialDescription(value) {
  return String(value || '').trim().replace(/\s+/g,' ').toLocaleLowerCase('de');
}

function renderSpecials() {
  if (!specialsMeta || !specialsPreviewCard || !specialsTableBody || !specialsCards) {
    return;
  }

  if (specialsSearch) {
    specialsSearch.value = state.specialsSearch || "";
  }
  if (specialsDescriptionFilter) {
    const descriptions = new Map();
    state.specials.forEach(special => {
      const label = String(special.description || '').trim().replace(/\s+/g,' ');
      if (label) descriptions.set(normalizeSpecialDescription(label),label);
    });
    if (state.specialsDescription && !descriptions.has(normalizeSpecialDescription(state.specialsDescription))) descriptions.set(normalizeSpecialDescription(state.specialsDescription),state.specialsDescription);
    specialsDescriptionFilter.innerHTML = '<option value="">Alle Workout-Typen</option>' + [...descriptions.values()].sort((a,b)=>a.localeCompare(b,'de')).map(label => `<option value="${escapeHtml(label)}"${normalizeSpecialDescription(label) === normalizeSpecialDescription(state.specialsDescription) ? ' selected' : ''}>${escapeHtml(label)}</option>`).join('');
  }
  if (specialsSortSelect) {
    specialsSortSelect.value = state.specialsSort || "updated_desc";
  }

  specialsUploadForm?.classList.toggle("hidden", !isAdmin());
  if (specialsUploadBtn) {
    specialsUploadBtn.disabled = state.specialsUploading;
    specialsUploadBtn.setAttribute("aria-busy", String(state.specialsUploading));
    specialsUploadBtn.textContent = state.specialsUploading ? "Lädt hoch..." : state.editingSpecialId ? "Special speichern" : "PDF hochladen";
  }
  if (specialsFavoriteFilterBtn) {
    specialsFavoriteFilterBtn.classList.toggle("is-active", state.specialsFavoritesOnly);
    specialsFavoriteFilterBtn.textContent = state.specialsFavoritesOnly ? "Alle Specials zeigen" : "Nur Favoriten";
  }
  if (specialsPinFavoritesBtn) {
    specialsPinFavoritesBtn.classList.toggle("is-active", state.specialsPinFavorites);
    specialsPinFavoritesBtn.textContent = state.specialsPinFavorites ? "Normale Reihenfolge" : "Favoriten zuerst";
  }
  if (specialsResetFiltersBtn) {
    specialsResetFiltersBtn.disabled = !hasActiveSpecialFilters();
  }
  if (specialsActiveFilters) {
    const chips = getActiveSpecialFilterChips();
    specialsActiveFilters.innerHTML = chips.length
      ? chips.map((chip, index) => `
          <button type="button" class="exercise-filter-chip" data-special-chip="${index}">
            <span>${escapeHtml(chip.label)}</span>
            <span aria-hidden="true">×</span>
          </button>
        `).join("")
      : "";
    specialsActiveFilters.classList.toggle("hidden", !chips.length);
    specialsActiveFilters.querySelectorAll("[data-special-chip]").forEach((button) => {
      button.addEventListener("click", () => {
        const chip = chips[Number(button.dataset.specialChip)];
        chip?.action?.();
      });
    });
  }

  const visibleSpecials = getSortedSpecials(
    getFilteredSpecials().filter((special) => !state.specialsFavoritesOnly || isSpecialFavorite(special.id)),
  );
  if (state.selectedSpecialId && !visibleSpecials.some((special) => special.id === state.selectedSpecialId)) {
    state.selectedSpecialId = visibleSpecials[0]?.id || null;
  }
  if (!state.selectedSpecialId && visibleSpecials.length) {
    state.selectedSpecialId = visibleSpecials[0].id;
  }

  const selectedSpecial = getSpecialById(state.selectedSpecialId);
  const selectedSpecialUrl = selectedSpecial ? getCachedSpecialSignedUrl(selectedSpecial.id) : null;
  const latestSpecialUpdate = state.specials.map((item) => item.updated_at || item.created_at).filter(Boolean).sort((a, b) => String(b).localeCompare(String(a)))[0] || null;

  if (selectedSpecial && !selectedSpecialUrl) {
    queueSpecialSignedUrl(selectedSpecial.id);
  }

  specialsMeta.innerHTML = `
    <h3>Bibliotheksstatus</h3>
    <p class="stat-meta">${state.specials.length} Specials in der App.</p>
    <p class="stat-meta">${state.specialFavorites.length} Favoriten gespeichert.</p>
    <p class="stat-meta">${latestSpecialUpdate ? `Zuletzt aktualisiert: ${escapeHtml(formatDateTimeLabel(latestSpecialUpdate))}` : "Noch kein Upload vorhanden."}</p>
    <p class="stat-meta">${isAdmin() ? "PDFs lädst du hier direkt in den CAMPUS hoch. Trainer sehen Vorschau, Details und Download." : "Hier findest du besondere Trainingsspecials als PDF mit Vorschau und Download."}</p>
  `;

  specialsPreviewCard.innerHTML = selectedSpecial
    ? `
      <div>
        <p class="eyebrow">PDF-Vorschau</p>
        <h3>${escapeHtml(selectedSpecial.title || "Special")}</h3>
      </div>
      <div class="specials-preview-meta">
        <span class="course-status-pill">${escapeHtml(selectedSpecial.file_name || "PDF-Datei")}</span>
        <span class="course-status-pill course-status-pill-info">${escapeHtml(formatFileSize(selectedSpecial.file_size))}</span>
        <span class="course-status-pill course-status-pill-warn">${escapeHtml(formatDateTimeLabel(selectedSpecial.updated_at || selectedSpecial.created_at))}</span>
      </div>
      ${String(selectedSpecial.description || "").trim() ? `<p class="exercise-copy">${escapeHtml(selectedSpecial.description)}</p>` : `<p class="exercise-copy-muted">Noch kein Workout-Typ hinterlegt.</p>`}
      <div class="stat-card-actions exercise-actions">
        <button type="button" class="ghost" data-special-detail="${escapeHtml(selectedSpecial.id)}">Details</button>
        <button type="button" class="${isSpecialFavorite(selectedSpecial.id) ? "primary" : "ghost"}" data-special-favorite="${escapeHtml(selectedSpecial.id)}">${isSpecialFavorite(selectedSpecial.id) ? "Favorit entfernt" : "Als Favorit"}</button>
        <button type="button" class="ghost" data-special-download="${escapeHtml(selectedSpecial.id)}">Download</button>
        ${isAdmin() ? `<button type="button" class="ghost" data-special-edit="${escapeHtml(selectedSpecial.id)}">Bearbeiten</button><button type="button" class="danger" data-special-delete="${escapeHtml(selectedSpecial.id)}">Löschen</button>` : ""}
      </div>
      <div class="specials-preview-frame">
        ${selectedSpecialUrl
          ? `<iframe src="${escapeHtml(`${selectedSpecialUrl}#view=FitH`)}" title="${escapeHtml(selectedSpecial.title || "PDF-Vorschau")}"></iframe>`
          : `<div class="specials-preview-placeholder"><p>${state.specialUrlLoadingId === selectedSpecial.id ? "PDF-Vorschau wird geladen..." : "PDF-Vorschau wird vorbereitet..."}</p></div>`}
      </div>
    `
    : `
      <div class="specials-preview-placeholder">
        <p>Noch kein Special ausgewählt. Wähle unten ein PDF aus der Liste.</p>
      </div>
    `;

  if (!visibleSpecials.length) {
    specialsTableBody.innerHTML = `
      <tr>
        <td colspan="5">
          <div class="empty-state">
            <p>Noch keine Specials sichtbar. Lade zuerst ein PDF hoch oder passe die Suche an.</p>
          </div>
        </td>
      </tr>
    `;
    specialsCards.innerHTML = `
      <div class="empty-state">
        <p>Noch keine Specials sichtbar. Lade zuerst ein PDF hoch oder passe die Suche an.</p>
      </div>
    `;
  } else {
    specialsTableBody.innerHTML = visibleSpecials.map((special) => `
      <tr class="${special.id === state.selectedSpecialId || isSpecialFavorite(special.id) ? "exercise-row-favorite" : ""}">
        <td><strong>${escapeHtml(special.title || "Ohne Titel")}</strong></td>
        <td>${escapeHtml(special.file_name || "-")}</td>
        <td>${escapeHtml(formatFileSize(special.file_size))}</td>
        <td>${escapeHtml(formatDateTimeLabel(special.updated_at || special.created_at))}</td>
        <td>
          <div class="mini-actions table-actions">
            <button type="button" class="ghost" data-special-preview="${escapeHtml(special.id)}">Vorschau</button>
            <button type="button" class="ghost" data-special-detail="${escapeHtml(special.id)}">Details</button>
            <button type="button" class="${isSpecialFavorite(special.id) ? "primary" : "ghost"}" data-special-favorite="${escapeHtml(special.id)}">${isSpecialFavorite(special.id) ? "Favorit entfernt" : "Als Favorit"}</button>
            <button type="button" class="ghost" data-special-download="${escapeHtml(special.id)}">Download</button>
            ${isAdmin() ? `<button type="button" class="ghost" data-special-edit="${escapeHtml(special.id)}">Bearbeiten</button><button type="button" class="danger" data-special-delete="${escapeHtml(special.id)}">Löschen</button>` : ""}
          </div>
        </td>
      </tr>
    `).join("");

    specialsCards.innerHTML = visibleSpecials.map((special) => `
      <article class="exercise-card specials-tile ${special.id === state.selectedSpecialId || isSpecialFavorite(special.id) ? "exercise-card-favorite" : ""}">
        <button type="button" class="specials-tile-cover" data-special-tile-preview="${escapeHtml(special.id)}" aria-label="PDF-Vorschau: ${escapeHtml(special.title || 'Special')}"><svg viewBox="0 0 64 76" width="56" height="66" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 3h26l14 14v56H12Z"/><path d="M38 3v15h14M21 33h22M21 43h22M21 53h15"/></svg><span>PDF ansehen</span></button>
        <div class="exercise-card-head">
          <div>
            <p class="eyebrow">Special</p>
            <h3>${escapeHtml(special.title || "Ohne Titel")}</h3>
          </div>
          <div class="course-status-grid">
            ${isSpecialFavorite(special.id) ? `<span class="course-status-pill course-status-pill-warn">Favorit</span>` : ""}
            <span class="course-status-pill">${escapeHtml(formatFileSize(special.file_size))}</span>
          </div>
        </div>
        ${String(special.description || "").trim() ? `<p class="exercise-copy">${escapeHtml(special.description)}</p>` : ""}
        <div class="stat-card-actions exercise-actions">
          <button type="button" class="ghost" data-special-preview="${escapeHtml(special.id)}">Vorschau</button>
          <button type="button" class="ghost" data-special-detail="${escapeHtml(special.id)}">Details</button>
          <button type="button" class="${isSpecialFavorite(special.id) ? "primary" : "ghost"}" data-special-favorite="${escapeHtml(special.id)}">${isSpecialFavorite(special.id) ? "Favorit entfernt" : "Als Favorit"}</button>
          <button type="button" class="ghost" data-special-download="${escapeHtml(special.id)}">Download</button>
          ${isAdmin() ? `<button type="button" class="ghost" data-special-edit="${escapeHtml(special.id)}">Bearbeiten</button><button type="button" class="danger" data-special-delete="${escapeHtml(special.id)}">Löschen</button>` : ""}
        </div>
      </article>
    `).join("");
  }

  renderSpecialActionIcons(specialsPanel);
  specialThumbnails.mount(specialsCards);
  specialsPanel?.querySelectorAll("[data-special-preview], [data-special-tile-preview]").forEach((button) => {
    button.addEventListener("click", () => {
      const specialId = button.dataset.specialPreview || button.dataset.specialTilePreview;
      state.selectedSpecialId = specialId;
      renderSpecials();
      queueSpecialSignedUrl(specialId);
      const preview = document.querySelector('#specialsPdfPreview');
      if (preview) { preview.open = true; preview.scrollIntoView({behavior:'smooth',block:'start'}); }
    });
  });
  specialsPanel?.querySelectorAll("[data-special-detail]").forEach((button) => {
    button.addEventListener("click", () => openSpecialDetailModal(button.dataset.specialDetail));
  });
  specialsPanel?.querySelectorAll("[data-special-favorite]").forEach((button) => {
    button.addEventListener("click", () => toggleSpecialFavorite(button.dataset.specialFavorite));
  });
  specialsPanel?.querySelectorAll("[data-special-download]").forEach((button) => {
    button.addEventListener("click", () => handleSpecialDownload(button.dataset.specialDownload));
  });
  specialsPanel?.querySelectorAll("[data-special-edit]").forEach((button) => {
    button.addEventListener("click", () => openSpecialEditForm(button.dataset.specialEdit));
  });
  specialsPanel?.querySelectorAll("[data-special-delete]").forEach((button) => {
    button.addEventListener("click", () => handleSpecialDelete(button.dataset.specialDelete));
  });
}

function renderWorkoutLibraryActionIcons(container, kind) {
  if (!container) return;
  container.querySelectorAll(`button[data-${kind}-detail], button[data-${kind}-favorite], button[data-${kind}-detail-favorite]`).forEach(button => {
    const favoriteId = button.getAttribute(`data-${kind}-favorite`) || button.getAttribute(`data-${kind}-detail-favorite`);
    const favorite = favoriteId !== null;
    const active = favorite && (kind === 'warmup' ? isWarmupFavorite(favoriteId) : isFinisherFavorite(favoriteId));
    const label = favorite ? active ? 'Favorit entfernen' : 'Als Favorit' : 'Details';
    const paths = favorite ? '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9Z"/>' : '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7h.01"/>';
    button.classList.add('library-icon-action');
    button.title = label; button.setAttribute('aria-label',label);
    if (favorite) button.setAttribute('aria-pressed',String(active));
    button.innerHTML = `<svg viewBox="0 0 24 24" width="21" height="21" fill="${active ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${paths}</svg>`;
  });
}

function renderSpecialActionIcons(container, kind = 'special') {
  if (!container) return;
  const icons = {
    preview: kind === 'music' ? '<path d="m8 4 12 8-12 8Z"/>' : '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
    detail: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7h.01"/>',
    favorite: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9Z"/>',
    download: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>',
    edit: '<path d="m16 3 5 5-12 12-6 1 1-6ZM13 6l5 5"/>',
    delete: '<path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/>',
  };
  const labels = {preview:'Vorschau',detail:'Details',favorite:'Als Favorit',download:'Download',edit:'Bearbeiten',delete:'Löschen'};
  Object.entries(icons).forEach(([action, paths]) => {
    container.querySelectorAll(`button[data-${kind}-${action}]`).forEach(button => {
      const active = action === 'favorite' && isSpecialFavorite(button.dataset.specialFavorite);
      const label = active ? 'Favorit entfernen' : labels[action];
      button.classList.add('special-icon-action');
      button.title = label;
      button.setAttribute('aria-label',label);
      if (action === 'favorite') button.setAttribute('aria-pressed',String(active));
      button.innerHTML = `<svg viewBox="0 0 24 24" width="21" height="21" fill="${active ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${paths}</svg>`;
    });
  });
}

function renderSpecialDetailView() {
  if (!specialDetailModal || !specialDetailBody || !specialDetailTitle) {
    return;
  }

  if (specialDetailModal.classList.contains("hidden")) {
    return;
  }

  const special = getSpecialById(state.selectedSpecialId);
  if (!special) {
    specialDetailModal.classList.add("hidden");
    return;
  }

  const signedUrl = getCachedSpecialSignedUrl(special.id);
  const isFavorite = isSpecialFavorite(special.id);
  specialDetailTitle.textContent = special.title || "PDF-Details";
  specialDetailBody.innerHTML = `
    <div class="course-status-grid">
      ${isFavorite ? `<span class="course-status-pill course-status-pill-warn">Favorit</span>` : ""}
      <span class="course-status-pill">${escapeHtml(special.file_name || "PDF-Datei")}</span>
      <span class="course-status-pill course-status-pill-info">${escapeHtml(formatFileSize(special.file_size))}</span>
      <span class="course-status-pill course-status-pill-warn">${escapeHtml(formatDateTimeLabel(special.updated_at || special.created_at))}</span>
    </div>
    ${String(special.description || "").trim() ? `
      <section class="exercise-detail-card">
        <h4>Workout-Typ</h4>
        <div class="exercise-detail-list">
          <div class="exercise-detail-item">
            <p class="exercise-copy">${escapeHtml(special.description)}</p>
          </div>
        </div>
      </section>
    ` : ""}
    <div class="stat-card-actions exercise-actions">
      <button type="button" class="${isFavorite ? "primary" : "ghost"}" data-special-favorite="${escapeHtml(special.id)}">${isFavorite ? "Favorit entfernt" : "Als Favorit"}</button>
      <button type="button" class="ghost" data-special-download="${escapeHtml(special.id)}">Download</button>
      ${signedUrl ? `<a class="ghost" href="${escapeHtml(signedUrl)}" target="_blank" rel="noreferrer">PDF separat öffnen</a>` : ""}
    </div>
    <div class="specials-detail-frame">
      ${signedUrl
        ? `<iframe src="${escapeHtml(`${signedUrl}#view=FitH`)}" title="${escapeHtml(special.title || "PDF-Details")}"></iframe>`
        : `<div class="specials-preview-placeholder"><p>${state.specialUrlLoadingId === special.id ? "PDF-Vorschau wird geladen..." : "PDF-Vorschau wird vorbereitet..."}</p></div>`}
    </div>
  `;

  renderSpecialActionIcons(specialDetailBody);
  specialDetailBody.querySelectorAll("[data-special-download]").forEach((button) => {
    button.addEventListener("click", () => handleSpecialDownload(button.dataset.specialDownload));
  });
  specialDetailBody.querySelectorAll("[data-special-favorite]").forEach((button) => {
    button.addEventListener("click", () => toggleSpecialFavorite(button.dataset.specialFavorite));
  });

  specialDetailModal.classList.remove("hidden");
}

function renderMusic() {
  if (!musicMeta || !musicPreviewCard || !musicTableBody || !musicCards) {
    return;
  }

  if (musicSearch) {
    musicSearch.value = state.musicSearch || "";
  }

  musicUploadForm?.classList.toggle("hidden", !isAdmin());
  if (musicUploadBtn) {
    musicUploadBtn.disabled = state.musicUploading;
    musicUploadBtn.setAttribute("aria-busy", String(state.musicUploading));
    musicUploadBtn.textContent = state.musicUploading ? "Lädt hoch..." : "Musik hochladen";
  }

  const visibleMusic = getFilteredMusic();
  if (state.selectedMusicId && !visibleMusic.some((item) => item.id === state.selectedMusicId)) {
    state.selectedMusicId = visibleMusic[0]?.id || null;
  }
  if (!state.selectedMusicId && visibleMusic.length) {
    state.selectedMusicId = visibleMusic[0].id;
  }

  const selectedMusic = getMusicById(state.selectedMusicId);
  const selectedMusicUrl = selectedMusic ? getCachedMusicSignedUrl(selectedMusic.id) : null;
  const latestMusicUpdate = state.music.map((item) => item.updated_at || item.created_at).filter(Boolean).sort((a, b) => String(b).localeCompare(String(a)))[0] || null;

  if (selectedMusic && !selectedMusicUrl) {
    queueMusicSignedUrl(selectedMusic.id);
  }

  musicMeta.innerHTML = `
    <h3>Bibliotheksstatus</h3>
    <p class="stat-meta">${state.music.length} Tracks in der App.</p>
    <p class="stat-meta">${latestMusicUpdate ? `Zuletzt aktualisiert: ${escapeHtml(formatDateTimeLabel(latestMusicUpdate))}` : "Noch kein Upload vorhanden."}</p>
    <p class="stat-meta">${isAdmin() ? "Audio-Dateien lädst du hier direkt in den CAMPUS hoch. Trainer können sie sofort anhören oder herunterladen." : "Hier findest du Musik und Playbacks zum direkten Anhören oder Herunterladen."}</p>
  `;

  musicPreviewCard.innerHTML = selectedMusic
    ? `
      <div>
        <p class="eyebrow">Audio-Vorschau</p>
        <h3>${escapeHtml(selectedMusic.title || "Track")}</h3>
      </div>
      <div class="specials-preview-meta">
        <span class="course-status-pill">${escapeHtml(selectedMusic.file_name || "Audio-Datei")}</span>
        <span class="course-status-pill course-status-pill-info">${escapeHtml(formatFileSize(selectedMusic.file_size))}</span>
        <span class="course-status-pill course-status-pill-warn">${escapeHtml(formatDateTimeLabel(selectedMusic.updated_at || selectedMusic.created_at))}</span>
      </div>
      ${String(selectedMusic.description || "").trim() ? `<p class="exercise-copy">${escapeHtml(selectedMusic.description)}</p>` : `<p class="exercise-copy-muted">Noch keine zusätzliche Beschreibung hinterlegt.</p>`}
      <div class="stat-card-actions exercise-actions">
        <button type="button" class="ghost" data-music-detail="${escapeHtml(selectedMusic.id)}">Details</button>
        <button type="button" class="ghost" data-music-download="${escapeHtml(selectedMusic.id)}">Download</button>
        ${isAdmin() ? `<button type="button" class="danger" data-music-delete="${escapeHtml(selectedMusic.id)}">Löschen</button>` : ""}
      </div>
      <div class="specials-preview-frame">
        ${selectedMusicUrl
          ? `<div class="stack"><audio class="music-player" controls preload="metadata" src="${escapeHtml(selectedMusicUrl)}"></audio></div>`
          : `<div class="specials-preview-placeholder"><p>${state.musicUrlLoadingId === selectedMusic.id ? "Audio-Vorschau wird geladen..." : "Audio-Vorschau wird vorbereitet..."}</p></div>`}
      </div>
    `
    : `
      <div class="specials-preview-placeholder">
        <p>Noch kein Track ausgewählt. Wähle unten Musik aus der Liste.</p>
      </div>
    `;

  if (!visibleMusic.length) {
    musicTableBody.innerHTML = `
      <tr>
        <td colspan="5">
          <div class="empty-state">
            <p>Noch keine Musik sichtbar. Lade zuerst einen Track hoch oder passe die Suche an.</p>
          </div>
        </td>
      </tr>
    `;
    musicCards.innerHTML = `
      <div class="empty-state">
        <p>Noch keine Musik sichtbar. Lade zuerst einen Track hoch oder passe die Suche an.</p>
      </div>
    `;
  } else {
    musicTableBody.innerHTML = visibleMusic.map((item) => `
      <tr class="${item.id === state.selectedMusicId ? "exercise-row-favorite" : ""}">
        <td><strong>${escapeHtml(item.title || "Ohne Titel")}</strong></td>
        <td>${escapeHtml(item.file_name || "-")}</td>
        <td>${escapeHtml(formatFileSize(item.file_size))}</td>
        <td>${escapeHtml(formatDateTimeLabel(item.updated_at || item.created_at))}</td>
        <td>
          <div class="mini-actions table-actions">
            <button type="button" class="ghost" data-music-preview="${escapeHtml(item.id)}">Vorschau</button>
            <button type="button" class="ghost" data-music-detail="${escapeHtml(item.id)}">Details</button>
            <button type="button" class="ghost" data-music-download="${escapeHtml(item.id)}">Download</button>
            ${isAdmin() ? `<button type="button" class="danger" data-music-delete="${escapeHtml(item.id)}">Löschen</button>` : ""}
          </div>
        </td>
      </tr>
    `).join("");

    musicCards.innerHTML = visibleMusic.map((item) => `
      <article class="exercise-card ${item.id === state.selectedMusicId ? "exercise-card-favorite" : ""}">
        <div class="exercise-card-head">
          <div>
            <p class="eyebrow">Musik</p>
            <h3>${escapeHtml(item.title || "Ohne Titel")}</h3>
          </div>
          <div class="course-status-grid">
            <span class="course-status-pill">${escapeHtml(formatFileSize(item.file_size))}</span>
          </div>
        </div>
        <div class="exercise-meta-grid">
          <p><strong>Datei</strong><span>${escapeHtml(item.file_name || "-")}</span></p>
          <p><strong>Aktualisiert</strong><span>${escapeHtml(formatDateTimeLabel(item.updated_at || item.created_at))}</span></p>
        </div>
        ${String(item.description || "").trim() ? `<p class="exercise-copy">${escapeHtml(item.description)}</p>` : ""}
        <div class="stat-card-actions exercise-actions">
          <button type="button" class="ghost" data-music-preview="${escapeHtml(item.id)}">Vorschau</button>
          <button type="button" class="ghost" data-music-detail="${escapeHtml(item.id)}">Details</button>
          <button type="button" class="ghost" data-music-download="${escapeHtml(item.id)}">Download</button>
          ${isAdmin() ? `<button type="button" class="danger" data-music-delete="${escapeHtml(item.id)}">Löschen</button>` : ""}
        </div>
      </article>
    `).join("");
  }

  renderSpecialActionIcons(musicPanel,'music');
  musicPanel?.querySelectorAll("[data-music-preview]").forEach((button) => {
    button.addEventListener("click", () => {
      state.selectedMusicId = button.dataset.musicPreview;
      renderMusic();
      queueMusicSignedUrl(button.dataset.musicPreview);
    });
  });
  musicPanel?.querySelectorAll("[data-music-detail]").forEach((button) => {
    button.addEventListener("click", () => openMusicDetailModal(button.dataset.musicDetail));
  });
  musicPanel?.querySelectorAll("[data-music-download]").forEach((button) => {
    button.addEventListener("click", () => handleMusicDownload(button.dataset.musicDownload));
  });
  musicPanel?.querySelectorAll("[data-music-delete]").forEach((button) => {
    button.addEventListener("click", () => handleMusicDelete(button.dataset.musicDelete));
  });
}

function renderMusicDetailView() {
  if (!musicDetailModal || !musicDetailBody || !musicDetailTitle) {
    return;
  }

  if (musicDetailModal.classList.contains("hidden")) {
    return;
  }

  const music = getMusicById(state.selectedMusicId);
  if (!music) {
    musicDetailModal.classList.add("hidden");
    return;
  }

  const signedUrl = getCachedMusicSignedUrl(music.id);
  musicDetailTitle.textContent = music.title || "Track-Details";
  musicDetailBody.innerHTML = `
    <div class="course-status-grid">
      <span class="course-status-pill">${escapeHtml(music.file_name || "Audio-Datei")}</span>
      <span class="course-status-pill course-status-pill-info">${escapeHtml(formatFileSize(music.file_size))}</span>
      <span class="course-status-pill course-status-pill-warn">${escapeHtml(formatDateTimeLabel(music.updated_at || music.created_at))}</span>
    </div>
    ${String(music.description || "").trim() ? `
      <section class="exercise-detail-card">
        <h4>Beschreibung</h4>
        <div class="exercise-detail-list">
          <div class="exercise-detail-item">
            <p class="exercise-copy">${escapeHtml(music.description)}</p>
          </div>
        </div>
      </section>
    ` : ""}
    <div class="stat-card-actions exercise-actions">
      <button type="button" class="ghost" data-music-download="${escapeHtml(music.id)}">Download</button>
      ${signedUrl ? `<a class="ghost" href="${escapeHtml(signedUrl)}" target="_blank" rel="noreferrer">Audio separat öffnen</a>` : ""}
    </div>
    <div class="specials-detail-frame">
      ${signedUrl
        ? `<div class="stack" style="padding:24px;"><audio class="music-player" controls preload="metadata" src="${escapeHtml(signedUrl)}"></audio></div>`
        : `<div class="specials-preview-placeholder"><p>${state.musicUrlLoadingId === music.id ? "Audio-Vorschau wird geladen..." : "Audio-Vorschau wird vorbereitet..."}</p></div>`}
    </div>
  `;

  renderSpecialActionIcons(musicDetailBody,'music');
  musicDetailBody.querySelectorAll("[data-music-download]").forEach((button) => {
    button.addEventListener("click", () => handleMusicDownload(button.dataset.musicDownload));
  });

  musicDetailModal.classList.remove("hidden");
}

async function handleMusicUpload(event) {
  event.preventDefault();

  if (!isAdmin()) {
    notify("Nur Admins können CAMPUS-Musik hochladen.", true);
    return;
  }
  if (!state.supabase) {
    return;
  }

  const formData = new FormData(musicUploadForm);
  const title = String(formData.get("title") || "").trim();
  const description = String(formData.get("description") || "").trim();
  const file = formData.get("file");

  if (!title) {
    notify("Bitte einen Titel für den Track eingeben.", true);
    return;
  }
  if (!(file instanceof File) || !file.size) {
    notify("Bitte eine Audio-Datei auswählen.", true);
    return;
  }
  if (file.type && !String(file.type).startsWith("audio/")) {
    notify("Es können nur Audio-Dateien hochgeladen werden.", true);
    return;
  }

  state.musicUploading = true;
  renderMusic();
  notify("Audio-Upload wird gestartet...");

  const fileExtension = getFileExtension(file?.name) || "mp3";
  const storagePath = `${new Date().toISOString().slice(0, 10)}/${crypto.randomUUID()}.${fileExtension}`;

  try {
    const uploadResult = await withTimeout(
      state.supabase
        .storage
        .from(MUSIC_BUCKET)
        .upload(storagePath, file, {
          contentType: file.type || "audio/mpeg",
          upsert: false,
        }),
      45000,
      "Der Audio-Upload zu Supabase dauert zu lange. Bitte später erneut versuchen.",
    );

    if (uploadResult.error) {
      throw uploadResult.error;
    }

    const payload = {
      title,
      description: description || null,
      file_name: file.name || "track.mp3",
      storage_path: storagePath,
      mime_type: file.type || "audio/mpeg",
      file_size: file.size || null,
      uploaded_by: state.session?.user?.id || null,
      updated_at: new Date().toISOString(),
    };

    const dbResult = await withTimeout(
      state.supabase.from("campus_music").insert(payload),
      20000,
      "Der Bibliothekseintrag für die Musik konnte nicht rechtzeitig gespeichert werden.",
    );

    if (dbResult.error) {
      await state.supabase.storage.from(MUSIC_BUCKET).remove([storagePath]);
      throw dbResult.error;
    }

    musicUploadForm?.reset();
    await withTimeout(
      refreshVisibleData({ context: "Music upload refresh", silent: true }),
      30000,
      "Die Musik-Liste konnte nach dem Upload nicht rechtzeitig aktualisiert werden.",
    );
    state.selectedMusicId = state.music[0]?.id || state.selectedMusicId;
    renderMusic();
    notify(`Track "${title}" wurde hochgeladen.`);
  } catch (error) {
    notify(getFriendlySupabaseMessage(error, "Musik konnte nicht hochgeladen werden."), true);
  } finally {
    state.musicUploading = false;
    renderMusic();
  }
}

async function handleMusicDelete(musicId) {
  const music = getMusicById(musicId);
  if (!music || !isAdmin()) {
    return;
  }

  const confirmed = window.confirm(`Soll "${music.title || music.file_name}" wirklich gelöscht werden?`);
  if (!confirmed) {
    return;
  }

  const deleteDbResult = await state.supabase.from("campus_music").delete().eq("id", music.id);
  if (deleteDbResult.error) {
    notify(getFriendlySupabaseMessage(deleteDbResult.error, "Musik konnte nicht gelöscht werden."), true);
    return;
  }

  await state.supabase.storage.from(MUSIC_BUCKET).remove([music.storage_path]);
  state.music = state.music.filter((item) => item.id !== music.id);
  state.musicSignedUrls[music.id] = null;
  if (state.selectedMusicId === music.id) {
    state.selectedMusicId = state.music[0]?.id || null;
  }
  renderMusic();
  closeMusicDetailModal();
  renderCampusOverview();
  notify(`"${music.title || music.file_name}" wurde gelöscht.`);
}

async function handleSpecialUpload(event) {
  event.preventDefault();

  if (!isAdmin()) {
    notify("Nur Admins können CAMPUS-Specials hochladen.", true);
    return;
  }
  if (!state.supabase) {
    return;
  }

  const formData = new FormData(specialsUploadForm);
  const specialId = normalizeOptionalId(formData.get("specialId"));
  const title = String(formData.get("title") || "").trim();
  const description = String(formData.get("description") || "").trim();
  const file = formData.get("file");
  const existingSpecial = specialId ? getSpecialById(specialId) : null;

  if (!title) {
    notify("Bitte einen Titel für das Special eingeben.", true);
    return;
  }
  if (!existingSpecial && (!(file instanceof File) || !file.size)) {
    notify("Bitte eine PDF-Datei auswählen.", true);
    return;
  }
  if (file instanceof File && file.size && file.type && file.type !== "application/pdf") {
    notify("Es können nur PDF-Dateien hochgeladen werden.", true);
    return;
  }

  state.specialsUploading = true;
  renderSpecials();
  notify("PDF-Upload wird gestartet...");

  const fileExtension = getFileExtension(file?.name || existingSpecial?.file_name) || "pdf";
  let storagePath = existingSpecial?.storage_path || `${new Date().toISOString().slice(0, 10)}/${crypto.randomUUID()}.${fileExtension}`;
  let replacedOldPath = null;

  try {
    if (file instanceof File && file.size) {
      if (existingSpecial) {
        storagePath = `${new Date().toISOString().slice(0, 10)}/${crypto.randomUUID()}.${fileExtension}`;
      }
      const uploadResult = await withTimeout(
        state.supabase
          .storage
          .from(SPECIALS_BUCKET)
          .upload(storagePath, file, {
            contentType: "application/pdf",
            upsert: false,
          }),
        45000,
        "Der PDF-Upload zu Supabase dauert zu lange. Bitte später erneut versuchen.",
      );

      if (uploadResult.error) {
        throw uploadResult.error;
      }
      if (existingSpecial?.storage_path && existingSpecial.storage_path !== storagePath) {
        replacedOldPath = existingSpecial.storage_path;
      }
      notify("PDF wurde hochgeladen. Speichere jetzt den Eintrag in der Bibliothek...");
    }

    const payload = {
      title,
      description: description || null,
      file_name: (file instanceof File && file.size ? file.name : existingSpecial?.file_name) || "special.pdf",
      storage_path: storagePath,
      mime_type: (file instanceof File && file.size ? file.type : existingSpecial?.mime_type) || "application/pdf",
      file_size: (file instanceof File && file.size ? file.size : existingSpecial?.file_size) || null,
      uploaded_by: state.session?.user?.id || null,
      updated_at: new Date().toISOString(),
    };

    const dbResult = specialId
      ? await withTimeout(
        state.supabase.from("campus_specials").update(payload).eq("id", specialId),
        20000,
        "Der Bibliothekseintrag für das Special konnte nicht rechtzeitig gespeichert werden.",
      )
      : await withTimeout(
        state.supabase.from("campus_specials").insert(payload),
        20000,
        "Der Bibliothekseintrag für das Special konnte nicht rechtzeitig gespeichert werden.",
      );

    if (dbResult.error) {
      if (!specialId) {
        await state.supabase.storage.from(SPECIALS_BUCKET).remove([storagePath]);
      }
      throw dbResult.error;
    }

    if (replacedOldPath) {
      await state.supabase.storage.from(SPECIALS_BUCKET).remove([replacedOldPath]);
    }

    resetSpecialForm();
    await withTimeout(
      refreshVisibleData({ context: "Special upload refresh", silent: true }),
      30000,
      "Die Special-Liste konnte nach dem Upload nicht rechtzeitig aktualisiert werden.",
    );
    state.selectedSpecialId = state.specials[0]?.id || state.selectedSpecialId;
    renderSpecials();
    notify(specialId ? `Special "${title}" wurde aktualisiert.` : `Special "${title}" wurde hochgeladen.`);
  } catch (error) {
    notify(getFriendlySupabaseMessage(error, "Special konnte nicht hochgeladen werden."), true);
  } finally {
    state.specialsUploading = false;
    renderSpecials();
  }
}

function renderFinishers() {
  if (!finisherCards || !finisherSyncMeta || !finisherTableBody) {
    return;
  }

  if (finisherSearch) {
    finisherSearch.value = state.finisherSearch || "";
  }

  if (finisherSyncBtn) {
    finisherSyncBtn.classList.toggle("hidden", !isAdmin());
    finisherSyncBtn.disabled = state.finisherSyncing;
    finisherSyncBtn.setAttribute("aria-busy", String(state.finisherSyncing));
    finisherSyncBtn.textContent = state.finisherSyncing ? "Synchronisiert..." : "Jetzt mit Notion synchronisieren";
  }
  if (finisherFavoriteFilterBtn) {
    finisherFavoriteFilterBtn.classList.toggle("is-active", state.finisherFavoritesOnly);
    finisherFavoriteFilterBtn.textContent = state.finisherFavoritesOnly ? "Alle Finisher zeigen" : "Nur Favoriten";
  }
  if (finisherPinFavoritesBtn) {
    finisherPinFavoritesBtn.classList.toggle("is-active", state.finisherPinFavorites);
    finisherPinFavoritesBtn.textContent = state.finisherPinFavorites ? "Normale Reihenfolge" : "Favoriten zuerst";
  }
  if (finisherResetFiltersBtn) {
    finisherResetFiltersBtn.disabled = !hasActiveFinisherFilters();
  }
  if (finisherActiveFilters) {
    const chips = getActiveFinisherFilterChips();
    finisherActiveFilters.innerHTML = chips.length
      ? chips.map((chip, index) => `
          <button type="button" class="exercise-filter-chip" data-finisher-chip="${index}">
            <span>${escapeHtml(chip.label)}</span>
            <span aria-hidden="true">×</span>
          </button>
        `).join("")
      : "";
    finisherActiveFilters.classList.toggle("hidden", !chips.length);
    finisherActiveFilters.querySelectorAll("[data-finisher-chip]").forEach((button) => {
      button.addEventListener("click", () => {
        const chip = chips[Number(button.dataset.finisherChip)];
        chip?.action?.();
      });
    });
  }

  const latestSync = state.finishers
    .map((finisher) => finisher.synced_at)
    .filter(Boolean)
    .sort((left, right) => String(right).localeCompare(String(left)))[0] || null;

  finisherSyncMeta.innerHTML = `
    <h3>Sync-Status</h3>
    <p class="stat-meta">${state.finishers.length} aktive Finisher in der App.</p>
    <p class="stat-meta">${state.finisherFavorites.length} Favoriten gespeichert.</p>
    <p class="stat-meta">${latestSync ? `Zuletzt synchronisiert: ${escapeHtml(formatDateTimeLabel(latestSync))}` : "Noch kein Sync vorhanden."}</p>
    <p class="stat-meta">${isAdmin() ? "Pflege läuft über Notion. Hier synchronisierst du und prüfst die Finisher-Bibliothek." : "Pflege läuft über Notion. Hier können Trainer schnell Ideen für Abschlussblöcke sammeln."}</p>
  `;

  const finishers = getSortedFinishers(getFilteredFinishers());
  if (!finishers.length) {
    finisherTableBody.innerHTML = `
      <tr>
        <td colspan="6">
          <div class="empty-state">
            <p>Noch keine Finisher sichtbar. Lege zuerst den Notion-Sync an oder passe die Suche an.</p>
          </div>
        </td>
      </tr>
    `;
    finisherCards.innerHTML = `
      <div class="empty-state">
        <p>Noch keine Finisher sichtbar. Lege zuerst den Notion-Sync an oder passe die Suche an.</p>
      </div>
    `;
    return;
  }

  finisherTableBody.innerHTML = finishers.map((finisher) => {
    const isFavorite = isFinisherFavorite(finisher.id);
    const finisherTypeLabel = getFinisherTypeLabel(finisher);
    const intensityLabel = getFinisherIntensityLabel(finisher);
    const durationLabel = getFinisherDurationLabel(finisher);
    const equipmentLabel = getFinisherEquipmentLabel(finisher);
    return `
    <tr class="${isFavorite ? "exercise-row-favorite" : ""}">
      <td><strong>${escapeHtml(finisher.title || "Ohne Titel")}</strong></td>
      <td>${escapeHtml(finisherTypeLabel || "-")}</td>
      <td>${escapeHtml(durationLabel || "-")}</td>
      <td>${intensityLabel ? `<span class="exercise-table-emphasis">${escapeHtml(intensityLabel)}</span>` : "-"}</td>
      <td>${escapeHtml(equipmentLabel || "-")}</td>
      <td>
        <div class="mini-actions table-actions">
          <button type="button" class="ghost" data-finisher-detail="${escapeHtml(finisher.id)}">Details</button>
          <button type="button" class="${isFavorite ? "primary" : "ghost"}" data-finisher-favorite="${escapeHtml(finisher.id)}">${isFavorite ? "Favorit entfernt" : "Als Favorit"}</button>
        </div>
      </td>
    </tr>
  `;
  }).join("");

  finisherCards.innerHTML = finishers.map((finisher) => {
    const isFavorite = isFinisherFavorite(finisher.id);
    const finisherTypeLabel = getFinisherTypeLabel(finisher);
    const intensityLabel = getFinisherIntensityLabel(finisher);
    const durationLabel = getFinisherDurationLabel(finisher);
    const equipmentLabel = getFinisherEquipmentLabel(finisher);
    const tags = getFinisherFocusAreas(finisher).map((tag) => `<span class="exercise-tag">${escapeHtml(tag)}</span>`).join("");
    const links = [
      finisher.video_url ? `<a class="ghost" href="${escapeHtml(finisher.video_url)}" target="_blank" rel="noreferrer">Video öffnen</a>` : "",
      finisher.source_url ? `<a class="ghost" href="${escapeHtml(finisher.source_url)}" target="_blank" rel="noreferrer">Notion öffnen</a>` : "",
    ].filter(Boolean).join("");

    return `
      <article class="exercise-card ${isFavorite ? "exercise-card-favorite" : ""}">
        <div class="exercise-card-head">
          <div>
            <p class="eyebrow">Finisher</p>
            <h3>${escapeHtml(finisher.title || "Ohne Titel")}</h3>
          </div>
          <div class="course-status-grid">
            ${isFavorite ? `<span class="course-status-pill course-status-pill-warn">Favorit</span>` : ""}
            ${finisher.notion_favorite ? `<span class="course-status-pill course-status-pill-info">Notion-Favorit</span>` : ""}
            ${finisher.outdoor_suitable ? `<span class="course-status-pill">Outdoor</span>` : ""}
            ${finisherTypeLabel ? `<span class="course-status-pill">${escapeHtml(finisherTypeLabel)}</span>` : ""}
            ${intensityLabel ? `<span class="course-status-pill course-status-pill-info">${escapeHtml(intensityLabel)}</span>` : ""}
          </div>
        </div>
        <div class="exercise-meta-grid">
          ${finisherTypeLabel ? `<p><strong>Typ</strong><span>${escapeHtml(finisherTypeLabel)}</span></p>` : ""}
          ${intensityLabel ? `<p><strong>Intensität</strong><span>${escapeHtml(intensityLabel)}</span></p>` : ""}
          ${durationLabel ? `<p><strong>Dauer</strong><span>${escapeHtml(durationLabel)}</span></p>` : ""}
          ${equipmentLabel ? `<p><strong>Equipment</strong><span>${escapeHtml(equipmentLabel)}</span></p>` : ""}
        </div>
        ${String(finisher.description || finisher.coaching_cues || "").trim() ? `<p class="exercise-copy">${escapeHtml(finisher.description || finisher.coaching_cues || "")}</p>` : ""}
        ${tags ? `<div class="exercise-tag-row">${tags}</div>` : ""}
        <div class="stat-card-actions exercise-actions">
          <button type="button" class="ghost" data-finisher-detail="${escapeHtml(finisher.id)}">Details</button>
          <button type="button" class="${isFavorite ? "primary" : "ghost"}" data-finisher-favorite="${escapeHtml(finisher.id)}">${isFavorite ? "Favorit entfernt" : "Als Favorit"}</button>
          ${links}
        </div>
      </article>
    `;
  }).join("");

  renderWorkoutLibraryActionIcons(finisherPanel,'finisher');
  finisherTableBody.querySelectorAll("[data-finisher-detail]").forEach((button) => {
    button.addEventListener("click", () => openFinisherDetailModal(button.dataset.finisherDetail));
  });
  finisherTableBody.querySelectorAll("[data-finisher-favorite]").forEach((button) => {
    button.addEventListener("click", () => toggleFinisherFavorite(button.dataset.finisherFavorite));
  });
  finisherCards.querySelectorAll("[data-finisher-detail]").forEach((button) => {
    button.addEventListener("click", () => openFinisherDetailModal(button.dataset.finisherDetail));
  });
  finisherCards.querySelectorAll("[data-finisher-favorite]").forEach((button) => {
    button.addEventListener("click", () => toggleFinisherFavorite(button.dataset.finisherFavorite));
  });
}

async function handleFinisherSync() {
  if (!isAdmin()) {
    notify("Der Notion-Sync ist nur für Admins verfügbar.", true);
    return;
  }

  if (!state.session?.access_token) {
    notify("Bitte zuerst neu einloggen, damit der Sync autorisiert werden kann.", true);
    return;
  }

  state.finisherSyncing = true;
  renderFinishers();

  try {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 45000);
    const response = await fetch("/api/sync-finishers", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${state.session.access_token}`,
      },
      signal: controller.signal,
    });
    window.clearTimeout(timeoutId);

    const rawText = await response.text();
    let payload = {};
    try {
      payload = rawText ? JSON.parse(rawText) : {};
    } catch (parseError) {
      payload = { error: rawText || null };
    }

    if (!response.ok) {
      throw new Error(
        payload?.error
        || payload?.message
        || `Finisher-Sync fehlgeschlagen (${response.status}).`,
      );
    }

    await refreshVisibleData({ context: "Finisher sync refresh", silent: true });
    notify(payload?.message || `${payload?.synced || 0} Finisher wurden synchronisiert.`);
  } catch (error) {
    if (error?.name === "AbortError") {
      notify("Der Finisher-Sync dauert zu lange. Bitte Vercel-Logs prüfen oder den Sync später erneut starten.", true);
    } else {
      notify(error.message || "Finisher-Sync fehlgeschlagen.", true);
    }
  } finally {
    state.finisherSyncing = false;
    renderFinishers();
  }
}

function renderWarmups() {
  if (!warmupCards || !warmupSyncMeta || !warmupTableBody) {
    return;
  }

  if (warmupSearch) {
    warmupSearch.value = state.warmupSearch || "";
  }

  if (warmupSyncBtn) {
    warmupSyncBtn.classList.toggle("hidden", !isAdmin());
    warmupSyncBtn.disabled = state.warmupSyncing;
    warmupSyncBtn.setAttribute("aria-busy", String(state.warmupSyncing));
    warmupSyncBtn.textContent = state.warmupSyncing ? "Synchronisiert..." : "Jetzt mit Notion synchronisieren";
  }
  if (warmupFavoriteFilterBtn) {
    warmupFavoriteFilterBtn.classList.toggle("is-active", state.warmupFavoritesOnly);
    warmupFavoriteFilterBtn.textContent = state.warmupFavoritesOnly ? "Alle Warm-Ups zeigen" : "Nur Favoriten";
  }
  if (warmupPinFavoritesBtn) {
    warmupPinFavoritesBtn.classList.toggle("is-active", state.warmupPinFavorites);
    warmupPinFavoritesBtn.textContent = state.warmupPinFavorites ? "Normale Reihenfolge" : "Favoriten zuerst";
  }
  if (warmupResetFiltersBtn) {
    warmupResetFiltersBtn.disabled = !hasActiveWarmupFilters();
  }
  if (warmupActiveFilters) {
    const chips = getActiveWarmupFilterChips();
    warmupActiveFilters.innerHTML = chips.length
      ? chips.map((chip, index) => `
          <button type="button" class="exercise-filter-chip" data-warmup-chip="${index}">
            <span>${escapeHtml(chip.label)}</span>
            <span aria-hidden="true">×</span>
          </button>
        `).join("")
      : "";
    warmupActiveFilters.classList.toggle("hidden", !chips.length);
    warmupActiveFilters.querySelectorAll("[data-warmup-chip]").forEach((button) => {
      button.addEventListener("click", () => {
        const chip = chips[Number(button.dataset.warmupChip)];
        chip?.action?.();
      });
    });
  }

  const latestSync = state.warmups
    .map((warmup) => warmup.synced_at)
    .filter(Boolean)
    .sort((left, right) => String(right).localeCompare(String(left)))[0] || null;

  warmupSyncMeta.innerHTML = `
    <h3>Sync-Status</h3>
    <p class="stat-meta">${state.warmups.length} aktive Warm-Ups in der App.</p>
    <p class="stat-meta">${state.warmupFavorites.length} Favoriten gespeichert.</p>
    <p class="stat-meta">${latestSync ? `Zuletzt synchronisiert: ${escapeHtml(formatDateTimeLabel(latestSync))}` : "Noch kein Sync vorhanden."}</p>
    <p class="stat-meta">${isAdmin() ? "Pflege läuft über Notion. Hier synchronisierst du und prüfst die Warm-Up-Bibliothek." : "Pflege läuft über Notion. Hier können Trainer schnell Warm-Up-Ideen sammeln."}</p>
  `;

  const warmups = getSortedWarmups(getFilteredWarmups());
  if (!warmups.length) {
    warmupTableBody.innerHTML = `
      <tr>
        <td colspan="4">
          <div class="empty-state">
            <p>Noch keine Warm-Ups sichtbar. Lege zuerst den Notion-Sync an oder passe die Suche an.</p>
          </div>
        </td>
      </tr>
    `;
    warmupCards.innerHTML = `
      <div class="empty-state">
        <p>Noch keine Warm-Ups sichtbar. Lege zuerst den Notion-Sync an oder passe die Suche an.</p>
      </div>
    `;
    return;
  }

  warmupTableBody.innerHTML = warmups.map((warmup) => {
    const isFavorite = isWarmupFavorite(warmup.id);
    const durationLabel = getWarmupDurationLabel(warmup);
    const equipmentLabel = getWarmupEquipmentLabel(warmup);
    return `
    <tr class="${isFavorite ? "exercise-row-favorite" : ""}">
      <td><strong>${escapeHtml(warmup.title || "Ohne Titel")}</strong></td>
      <td>${escapeHtml(durationLabel || "-")}</td>
      <td>${escapeHtml(equipmentLabel || "-")}</td>
      <td>
        <div class="mini-actions table-actions">
          <button type="button" class="ghost" data-warmup-detail="${escapeHtml(warmup.id)}">Details</button>
          <button type="button" class="${isFavorite ? "primary" : "ghost"}" data-warmup-favorite="${escapeHtml(warmup.id)}">${isFavorite ? "Favorit entfernt" : "Als Favorit"}</button>
        </div>
      </td>
    </tr>
  `;
  }).join("");

  warmupCards.innerHTML = warmups.map((warmup) => {
    const isFavorite = isWarmupFavorite(warmup.id);
    const warmupTypeLabel = getWarmupTypeLabel(warmup);
    const intensityLabel = getWarmupIntensityLabel(warmup);
    const durationLabel = getWarmupDurationLabel(warmup);
    const equipmentLabel = getWarmupEquipmentLabel(warmup);
    const tags = Array.from(new Set([
      ...getWarmupFocusAreas(warmup),
      ...getWarmupGoalTags(warmup),
      ...getWarmupWeatherTags(warmup),
    ])).map((tag) => `<span class="exercise-tag">${escapeHtml(tag)}</span>`).join("");
    const links = [
      warmup.video_url ? `<a class="ghost" href="${escapeHtml(warmup.video_url)}" target="_blank" rel="noreferrer">Video öffnen</a>` : "",
      warmup.source_url ? `<a class="ghost" href="${escapeHtml(warmup.source_url)}" target="_blank" rel="noreferrer">Notion öffnen</a>` : "",
    ].filter(Boolean).join("");

    return `
      <article class="exercise-card ${isFavorite ? "exercise-card-favorite" : ""}">
        <div class="exercise-card-head">
          <div>
            <p class="eyebrow">Warm-Up</p>
            <h3>${escapeHtml(warmup.title || "Ohne Titel")}</h3>
          </div>
          <div class="course-status-grid">
            ${isFavorite ? `<span class="course-status-pill course-status-pill-warn">Favorit</span>` : ""}
            ${warmupTypeLabel ? `<span class="course-status-pill">${escapeHtml(warmupTypeLabel)}</span>` : ""}
            ${intensityLabel ? `<span class="course-status-pill course-status-pill-info">${escapeHtml(intensityLabel)}</span>` : ""}
            ${durationLabel ? `<span class="course-status-pill course-status-pill-warn">${escapeHtml(durationLabel)}</span>` : ""}
          </div>
        </div>
        <div class="exercise-meta-grid">
          ${durationLabel ? `<p><strong>Dauer</strong><span>${escapeHtml(durationLabel)}</span></p>` : ""}
          ${equipmentLabel ? `<p><strong>Equipment</strong><span>${escapeHtml(equipmentLabel)}</span></p>` : ""}
          ${warmup.complexity ? `<p><strong>Komplexität</strong><span>${escapeHtml(warmup.complexity)}</span></p>` : ""}
          ${warmup.participant_count ? `<p><strong>Teilnehmerzahl</strong><span>${escapeHtml(warmup.participant_count)}</span></p>` : ""}
        </div>
        ${String(warmup.description || "").trim() ? `<p class="exercise-copy">${escapeHtml(warmup.description)}</p>` : ""}
        ${tags ? `<div class="exercise-tag-row">${tags}</div>` : ""}
        <div class="stat-card-actions exercise-actions">
          <button type="button" class="ghost" data-warmup-detail="${escapeHtml(warmup.id)}">Details</button>
          <button type="button" class="${isFavorite ? "primary" : "ghost"}" data-warmup-favorite="${escapeHtml(warmup.id)}">${isFavorite ? "Favorit entfernt" : "Als Favorit"}</button>
          ${links}
        </div>
      </article>
    `;
  }).join("");

  renderWorkoutLibraryActionIcons(warmupPanel,'warmup');
  warmupTableBody.querySelectorAll("[data-warmup-detail]").forEach((button) => {
    button.addEventListener("click", () => openWarmupDetailModal(button.dataset.warmupDetail));
  });
  warmupTableBody.querySelectorAll("[data-warmup-favorite]").forEach((button) => {
    button.addEventListener("click", () => toggleWarmupFavorite(button.dataset.warmupFavorite));
  });
  warmupCards.querySelectorAll("[data-warmup-detail]").forEach((button) => {
    button.addEventListener("click", () => openWarmupDetailModal(button.dataset.warmupDetail));
  });
  warmupCards.querySelectorAll("[data-warmup-favorite]").forEach((button) => {
    button.addEventListener("click", () => toggleWarmupFavorite(button.dataset.warmupFavorite));
  });
}

async function handleWarmupSync() {
  if (!isAdmin()) {
    notify("Der Notion-Sync ist nur für Admins verfügbar.", true);
    return;
  }

  if (!state.session?.access_token) {
    notify("Bitte zuerst neu einloggen, damit der Sync autorisiert werden kann.", true);
    return;
  }

  state.warmupSyncing = true;
  renderWarmups();

  try {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 45000);
    const response = await fetch("/api/sync-warmups", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${state.session.access_token}`,
      },
      signal: controller.signal,
    });
    window.clearTimeout(timeoutId);

    const rawText = await response.text();
    let payload = {};
    try {
      payload = rawText ? JSON.parse(rawText) : {};
    } catch (parseError) {
      payload = { error: rawText || null };
    }

    if (!response.ok) {
      throw new Error(
        payload?.error
        || payload?.message
        || `Warm-Up-Sync fehlgeschlagen (${response.status}).`,
      );
    }

    await refreshVisibleData({ context: "Warmup sync refresh", silent: true });
    notify(payload?.message || `${payload?.synced || 0} Warm-Ups wurden synchronisiert.`);
  } catch (error) {
    if (error?.name === "AbortError") {
      notify("Der Warm-Up-Sync dauert zu lange. Bitte Vercel-Logs prüfen oder den Sync später erneut starten.", true);
    } else {
      notify(error.message || "Warm-Up-Sync fehlgeschlagen.", true);
    }
  } finally {
    state.warmupSyncing = false;
    renderWarmups();
  }
}

function renderTodayDashboard() {
  renderTodaySchedule();
  todayCards.innerHTML = "";
  if (todayInsights) {
    todayInsights.innerHTML = "";
  }

  if (!state.courses.length) {
    todayCards.appendChild(emptyStateTemplate.content.cloneNode(true));
    return;
  }

  const today = getToday();
  const todaySessions = state.sessions.filter((session) => session.session_date === today);
  const todaySessionIds = new Set(todaySessions.map((session) => session.id));
  const todayRecords = state.records.filter((record) => todaySessionIds.has(record.session_id));
  const nextCourse = getNextCourseForToday();
  const openTrialRequests = getOpenTrialRequests();
  const nextOpenTrial = openTrialRequests[0] || null;

  const items = [
    {
      title: "Heute geplante Sessions",
      value: todaySessions.length,
      meta: formatDateLabel(today),
    },
    {
      title: "Heutige Check-ins",
      value: todayRecords.filter((record) => record.present).length,
      meta: "aktuell anwesend markiert",
    },
    {
      title: "Offene Probetrainings",
      value: openTrialRequests.length,
      meta: nextOpenTrial ? formatTrialSessionLabel(nextOpenTrial) : "aktuell keine offenen Probetrainings",
      action: nextOpenTrial
        ? () => {
            openTrialInAttendance(nextOpenTrial);
          }
        : null,
    },
    {
      title: "Nächster Fokus",
      value: nextCourse ? nextCourse.name : "Kein weiterer Kurs heute",
      meta: nextCourse?.time ? `${nextCourse.time} Uhr` : "kein Termin geplant",
    },
  ];

  items.forEach((item) => {
    const card = document.createElement("article");
    card.className = `stat-card today-stat-card${item.title === "Nächster Fokus" ? " today-focus-card" : ""}`;
    if (item.action) {
      card.classList.add("stat-card-clickable");
      card.role = "button";
      card.tabIndex = 0;
      card.addEventListener("click", item.action);
      card.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          item.action();
        }
      });
    }
    card.innerHTML = `
      <h3>${escapeHtml(item.title)}</h3>
      <p class="hero-stat">${escapeHtml(item.value)}</p>
      <p class="stat-meta">${escapeHtml(item.meta)}</p>
    `;
    todayCards.appendChild(card);
  });

  if (!todayInsights) {
    return;
  }

  if (!isAdmin()) {
    const nextCourseCard = document.createElement("article");
    nextCourseCard.className = "stat-card dashboard-card dashboard-card-ok";
    const nextCourseSnapshot = nextCourse ? getCourseStatusSnapshot(nextCourse) : null;
    nextCourseCard.innerHTML = `
      <h3>Nächster eigener Termin</h3>
      <p class="hero-stat">${escapeHtml(nextCourse ? nextCourse.name : "Heute nichts mehr geplant")}</p>
      <p class="stat-meta">${escapeHtml(nextCourse?.time ? `${nextCourse.time} Uhr` : "kein weiterer Termin heute")}</p>
      ${nextCourseSnapshot?.session ? `<p class="dashboard-detail-line">${escapeHtml(formatDateLabel(nextCourseSnapshot.session.session_date))} | ${nextCourseSnapshot.participants.length} Teilnehmende</p>` : ""}
    `;
    if (nextCourse) {
      const nextCourseActions = document.createElement("div");
      nextCourseActions.className = "stat-card-actions mini-actions";
      const openBtn = document.createElement("button");
      openBtn.type = "button";
      openBtn.className = "primary";
      openBtn.textContent = "Termin öffnen";
      openBtn.addEventListener("click", () => {
        state.selectedCourseId = nextCourse.id;
        if (nextCourseSnapshot?.session && attendanceDate) {
          attendanceDate.value = nextCourseSnapshot.session.session_date;
        }
        setActiveSection("#attendancePanel");
      });
      nextCourseActions.appendChild(openBtn);
      nextCourseCard.appendChild(nextCourseActions);
    }
    todayInsights.appendChild(nextCourseCard);

    const taskCard = document.createElement("article");
    taskCard.className = "stat-card dashboard-card dashboard-card-neutral";
    taskCard.innerHTML = `
      <h3>Heute nur meine Aufgaben</h3>
      <p class="stat-meta">Offene Check-ins, Probetrainings, Einzelbuchungen und Umbuchungen für heute.</p>
    `;
    const taskList = document.createElement("div");
    taskList.className = "stack";
    const trainerTasks = getTrainerTodayTaskRows();
    if (trainerTasks.length) {
      trainerTasks.forEach((task) => {
        const row = document.createElement("button");
        row.type = "button";
        row.className = `list-row trainer-task-row trainer-task-row-${task.tone || "neutral"}`;
        row.innerHTML = `
          <div>
            <strong>${escapeHtml(task.title)}</strong>
            <div class="stat-meta">${escapeHtml(task.meta)}</div>
            <div class="dashboard-detail-line">${escapeHtml(task.detail)}</div>
          </div>
          <span class="status-pill ${task.tone === "warn" ? "status-pill-warn" : task.tone === "info" ? "status-pill-info" : "status-pill-ok"}">Öffnen</span>
        `;
        row.addEventListener("click", task.action);
        taskList.appendChild(row);
      });
    } else {
      taskList.innerHTML = '<p class="stat-meta">Heute sind aktuell keine offenen Trainer-Aufgaben vorhanden.</p>';
    }
    taskCard.appendChild(taskList);
    todayInsights.appendChild(taskCard);
    return;
  }

  const activeSeason = getSelectedSeason() || state.seasons.find((season) => season.status === "aktiv") || null;
  if (!activeSeason) {
    const card = document.createElement("article");
    card.className = "stat-card";
    card.innerHTML = `
      <h3>Season-Fokus</h3>
      <p class="stat-meta">Noch keine aktive Season vorhanden.</p>
    `;
    todayInsights.appendChild(card);
    return;
  }

  const activeBookings = state.seasonBookings.filter((booking) => booking.season_id === activeSeason.id);
  const renewalCandidates = getRenewalCandidates(activeSeason.id);
  const rewardSummary = activeBookings.reduce((sum, booking) => sum + getFreeSeasonRewardStatus(booking).availableRewards, 0);
  const rewardReadyCount = activeBookings.filter((booking) => getFreeSeasonRewardStatus(booking).availableRewards > 0).length;
  const rewardNearCount = activeBookings.filter((booking) => {
    const reward = getFreeSeasonRewardStatus(booking);
    return reward.availableRewards === 0 && reward.remainingToNext > 0 && reward.remainingToNext <= 1;
  }).length;
  const packageSummary = [
    { label: "1x TRAIN", count: activeBookings.filter((booking) => booking.package_type === "1x TRAIN").length },
    { label: "2x BEAT", count: activeBookings.filter((booking) => booking.package_type === "2x BEAT").length },
    { label: "3x REPEAT", count: activeBookings.filter((booking) => booking.package_type === "3x REPEAT").length },
  ];

  const nextSeason = getNextSeasonForRenewal(activeSeason);
  const insightCards = [
    {
      title: "Aktive Season",
      value: activeSeason.name,
      meta: `${activeSeason.start_date} bis ${activeSeason.end_date}`,
      tone: "ok",
    },
    {
      title: "Verlängerung",
      value: nextSeason ? nextSeason.name : "Noch keine Folge-Season",
      meta: nextSeason ? "Verlängerung möglich" : "am besten jetzt duplizieren",
      tone: nextSeason ? "ok" : "warn",
    },
    {
      title: "Paketmix",
      value: packageSummary.map((entry) => `${entry.label}: ${entry.count}`).join(" | "),
      meta: `${activeBookings.length} aktive Buchungen`,
      tone: "neutral",
    },
    {
      title: "Rueckhol-Kandidaten",
      value: renewalCandidates.length,
      meta: "unter 60% Teilnahme in aktiver Season",
      tone: renewalCandidates.length ? "critical" : "ok",
    },
    {
      title: "Gratis-Seasons",
      value: rewardSummary,
      meta: rewardReadyCount
        ? `${rewardReadyCount} Teilnehmer mit einloesbarer Gratis-Season`
        : rewardNearCount
          ? `${rewardNearCount} Teilnehmer kurz vor der Freistufe`
          : "noch keine freigeschaltete Gratis-Season",
      tone: rewardSummary || rewardNearCount ? "warn" : "neutral",
    },
  ];

  insightCards.forEach((item) => {
    const card = document.createElement("article");
    card.className = `stat-card dashboard-card dashboard-card-${item.tone || "neutral"}`;
    card.innerHTML = `
      <h3>${escapeHtml(item.title)}</h3>
      <p class="hero-stat">${escapeHtml(item.value)}</p>
      <p class="stat-meta">${escapeHtml(item.meta)}</p>
    `;
    todayInsights.appendChild(card);
  });

  todayInsights.appendChild(buildBeatOutOverviewCard(activeSeason));

  const trialReminderCard = document.createElement("article");
  trialReminderCard.className = `stat-card dashboard-card ${openTrialRequests.length ? "dashboard-card-warn" : "dashboard-card-ok"}`;
  trialReminderCard.innerHTML = `
    <h3>Probetraining im Blick</h3>
    <p class="stat-meta">Offene Probetrainings und anstehende Conversion-Fälle.</p>
  `;
  const trialReminderActions = document.createElement("div");
  trialReminderActions.className = "stat-card-actions mini-actions";
  const openTrialsBtn = document.createElement("button");
  openTrialsBtn.type = "button";
  openTrialsBtn.className = "ghost";
  openTrialsBtn.textContent = "Probetrainings öffnen";
  openTrialsBtn.addEventListener("click", () => {
    setActiveSection("#trialsPanel");
  });
  trialReminderActions.appendChild(openTrialsBtn);
  trialReminderCard.appendChild(trialReminderActions);
  const trialReminderList = document.createElement("div");
  trialReminderList.className = "stack";
  if (openTrialRequests.length) {
    openTrialRequests.slice(0, 5).forEach((trial) => {
      const row = document.createElement("div");
      row.className = "list-row trial-reminder-row";
      row.role = "button";
      row.tabIndex = 0;
      const openTrialCourse = () => openTrialInAttendance(trial);
      row.innerHTML = `
        <div>
          <strong>${escapeHtml(trial.full_name)}</strong>
          <div class="stat-meta">${escapeHtml(formatTrialSessionLabel(trial))}</div>
        </div>
      `;
      const rowActions = document.createElement("div");
      rowActions.className = "mini-actions";
      const statusPill = document.createElement("span");
      statusPill.className = `status-pill ${trial.status === "teilgenommen" ? "status-pill-warn" : "status-pill-info"}`;
      statusPill.textContent = trial.status === "teilgenommen" ? "Conversion offen" : escapeHtml(trial.status);
      rowActions.appendChild(statusPill);
      const openBtn = document.createElement("button");
      openBtn.type = "button";
      openBtn.className = "ghost";
      openBtn.textContent = "Zum Kurs";
      openBtn.addEventListener("click", (event) => {
        event.stopPropagation();
        openTrialCourse();
      });
      rowActions.appendChild(openBtn);
      row.appendChild(rowActions);
      row.addEventListener("click", openTrialCourse);
      row.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          openTrialCourse();
        }
      });
      trialReminderList.appendChild(row);
    });
  } else {
    trialReminderList.innerHTML = '<p class="stat-meta">Aktuell keine offenen Probetrainings.</p>';
  }
  trialReminderCard.appendChild(trialReminderList);
  todayInsights.appendChild(trialReminderCard);
}

function openTrialInAttendance(trial) {
  const session = trial?.attendance_session_id
    ? state.sessions.find((entry) => entry.id === trial.attendance_session_id) || null
    : null;
  state.attendanceStandaloneFocus = trial?.id
    ? {
        type: "trial",
        id: trial.id,
      }
    : null;
  if (trial?.course_id) {
    state.selectedCourseId = trial.course_id;
  }
  state.attendanceSeasonId = session?.season_id || null;
  if (session?.session_date && attendanceDate) {
    attendanceDate.value = session.session_date;
  }
  setActiveSection("#attendancePanel");
}

function openDropInInAttendance(dropIn) {
  const session = dropIn?.attendance_session_id
    ? state.sessions.find((entry) => entry.id === dropIn.attendance_session_id) || null
    : null;
  state.attendanceStandaloneFocus = dropIn?.id
    ? {
        type: "dropin",
        id: dropIn.id,
      }
    : null;
  if (dropIn?.course_id) {
    state.selectedCourseId = dropIn.course_id;
  }
  state.attendanceSeasonId = session?.season_id || null;
  if (session?.session_date && attendanceDate) {
    attendanceDate.value = session.session_date;
  }
  setActiveSection("#attendancePanel");
}

function renderPlanning() {
  if (!planningPreview || !planNextBtn || !planMonthBtn) {
    return;
  }
  planningPreview.innerHTML = "";

  const course = getSelectedCourse();
  if (!course) {
    planningPreview.appendChild(emptyStateTemplate.content.cloneNode(true));
    planNextBtn.disabled = true;
    planMonthBtn.disabled = true;
    return;
  }

  const canPlan = canEditCourse(course);
  planNextBtn.disabled = !canPlan;
  planMonthBtn.disabled = !canPlan;

  const nextDates = getUpcomingCourseDates(course, 6);
  if (!nextDates.length) {
    const card = document.createElement("article");
    card.className = "stat-card";
    card.innerHTML = `
      <h3>${escapeHtml(course.name)}</h3>
      <p class="stat-meta">Bitte Wochentag im Kurs pflegen, damit Termine geplant werden können.</p>
    `;
    planningPreview.appendChild(card);
    return;
  }

  nextDates.forEach((date) => {
    const exists = Boolean(getSessionForCourseAndDate(course.id, date));
    const card = document.createElement("article");
    card.className = "stat-card";
    card.innerHTML = `
      <h3>${escapeHtml(formatDateLabel(date))}</h3>
      <p class="stat-meta">${escapeHtml(course.name)}</p>
      <p class="stat-meta">${course.time ? `${escapeHtml(course.time)} Uhr` : "Uhrzeit offen"}</p>
      <p class="stat-meta">${exists ? "Bereits geplant" : "Noch nicht angelegt"}</p>
    `;
    planningPreview.appendChild(card);
  });
}

function renderSeasonSelects() {
  const draftSeasonId = bookingSeasonSelect?.value;
  if (!attendanceSeasonSelect && !bookingSeasonSelect) {
    return;
  }

  if (attendanceSeasonSelect) {
    attendanceSeasonSelect.innerHTML = "";
    const allOption = document.createElement("option");
    allOption.value = "";
    allOption.textContent = "Alle Seasons";
    attendanceSeasonSelect.appendChild(allOption);

    state.seasons.forEach((season) => {
      const option = document.createElement("option");
      option.value = season.id;
      option.textContent = `${season.name} (${season.start_date} - ${season.end_date})`;
      attendanceSeasonSelect.appendChild(option);
    });

      attendanceSeasonSelect.value = state.attendanceSeasonId || "";
  }

  if (bookingSeasonSelect) {
    bookingSeasonSelect.innerHTML = "";
    state.seasons.forEach((season) => {
      const option = document.createElement("option");
      option.value = season.id;
      option.textContent = `${season.name} (${season.start_date} - ${season.end_date})`;
      bookingSeasonSelect.appendChild(option);
    });

      bookingSeasonSelect.value = draftSeasonId
        ? state.seasons.some(season => season.id === draftSeasonId) ? draftSeasonId : ""
        : state.selectedSeasonId || state.seasons[0]?.id || "";
  }

  syncBookingDayInputs();
  renderBookingContacts();
  updateBookingDaysHint();
}

function renderSeasonDateEditor() {
  if (!seasonForm || !seasonDatePreview) {
    return;
  }

  const seasonDatesInput = seasonForm.querySelector('textarea[name="seasonDates"]');
  if (seasonDatesInput) {
    seasonDatesInput.value = state.seasonDraftDates.join(", ");
  }

  seasonDatePreview.innerHTML = "";
  if (!state.seasonDraftDates.length) {
    const empty = document.createElement("p");
    empty.className = "stat-meta";
    empty.textContent = "Noch keine exakten Season-Termine gepflegt.";
    seasonDatePreview.appendChild(empty);
    return;
  }

  state.seasonDraftDates.forEach((dateValue) => {
    const chip = document.createElement("div");
    chip.className = "season-date-chip";
    chip.innerHTML = `
      <span>${escapeHtml(formatDateLabel(dateValue))}</span>
      <button type="button" class="ghost">Entfernen</button>
    `;
    chip.querySelector("button").addEventListener("click", () => {
      state.seasonDraftDates = state.seasonDraftDates.filter((entry) => entry !== dateValue);
      renderSeasonDateEditor();
    });
    seasonDatePreview.appendChild(chip);
  });
}

function renderAttendanceSessionOptions() {
  if (!attendanceSessionPicker || !attendanceSessionSelect) {
    return;
  }

  const course = getSelectedCourse();
  const season = getSelectedSeason();
  if (!course || !season) {
    attendanceSessionPicker.classList.add("hidden");
    attendanceSessionSelect.innerHTML = "";
    return;
  }

  const sessions = getSeasonSessionsForCourse(season.id, course.id);
  if (!sessions.length) {
    attendanceSessionPicker.classList.add("hidden");
    attendanceSessionSelect.innerHTML = "";
    return;
  }

  attendanceSessionPicker.classList.remove("hidden");
  attendanceSessionSelect.innerHTML = "";
  sessions.forEach((session) => {
    const option = document.createElement("option");
    option.value = session.session_date;
    option.textContent = `${formatDateLabel(session.session_date)}${course.time ? ` | ${course.time} Uhr` : ""}`;
    attendanceSessionSelect.appendChild(option);
  });

  syncAttendanceDateWithSeasonSessions();
  attendanceSessionSelect.value = attendanceDate?.value || sessions[0].session_date;
}

function openSeasonEdit(season) {
  if (!seasonForm || !season) {
    return;
  }

  state.editingSeasonId = season.id;
  seasonForm.querySelector('input[name="seasonId"]').value = season.id;
  trainingManagement.editSeason(season.id);
  seasonForm.querySelector('input[name="name"]').value = season.name || "";
  seasonForm.querySelector('input[name="startDate"]').value = season.start_date || "";
  seasonForm.querySelector('select[name="status"]').value = season.status || "geplant";
  state.seasonDraftDates = getSeasonTrainingDates(season.id);
  renderSeasonDateEditor();
  saveSeasonBtn && (saveSeasonBtn.textContent = "Season aktualisieren");
  cancelSeasonEditBtn?.classList.remove("hidden");
  scrollToSection("#seasonPanel");
}

function resetSeasonForm() {
  if (!seasonForm) {
    return;
  }

  state.editingSeasonId = null;
  seasonForm.reset();
  seasonForm.querySelector('input[name="seasonId"]').value = "";
  state.seasonDraftDates = [];
  renderSeasonDateEditor();
  if (saveSeasonBtn) {
    saveSeasonBtn.textContent = "Season anlegen";
  }
  cancelSeasonEditBtn?.classList.add("hidden");
}

function renderSeasons() {
  if (!seasonList) {
    return;
  }

  seasonList.innerHTML = "";

  if (!isAdmin()) {
    return;
  }

  const visibleSeasons = getVisibleSeasons();
  if (!visibleSeasons.length) {
    seasonList.appendChild(emptyStateTemplate.content.cloneNode(true));
    return;
  }

  const activeCount = state.seasons.filter((season) => season.status === "aktiv").length;
  const plannedCount = state.seasons.filter((season) => season.status === "geplant").length;
  const closedCount = state.seasons.filter((season) => season.status === "abgeschlossen").length;
  const focusedSeason = state.seasons.find((entry) => entry.id === state.selectedSeasonId) || null;

  const overviewCard = document.createElement("article");
  overviewCard.className = "stat-card season-overview-card";
  overviewCard.innerHTML = `
    <div class="season-overview-head">
      <div>
        <p class="eyebrow">Season-Übersicht</p>
        <h3>${focusedSeason ? escapeHtml(focusedSeason.name) : "Alle Seasons"}</h3>
        <p class="stat-meta">${focusedSeason ? "Aktuell im Fokus für Buchungen und Verlängerungen." : "Wähle eine Season als Fokus oder arbeite über die Gesamtübersicht."}</p>
      </div>
      <div class="course-status-grid">
        <span class="course-status-pill">${state.seasons.length} gesamt</span>
        <span class="course-status-pill course-status-pill-info">${activeCount} aktiv</span>
        <span class="course-status-pill">${plannedCount} geplant</span>
        <span class="course-status-pill course-status-pill-warn">${closedCount} abgeschlossen</span>
      </div>
    </div>
  `;
  seasonList.appendChild(overviewCard);

  visibleSeasons.forEach((season) => {
    const card = document.createElement("article");
    const trainingDates = getSeasonTrainingDates(season.id);
    const isFocused = state.selectedSeasonId === season.id;
    card.className = `stat-card season-card${season.status === "aktiv" ? " season-card-active" : ""}${isFocused ? " season-card-focused" : ""}`;
    const bookings = state.seasonBookings.filter((booking) => booking.season_id === season.id);
    const nextSeason = getNextSeasonForRenewal(season);
    const dateRangeLabel = `${formatDateLabel(season.start_date)} bis ${formatDateLabel(season.end_date)}`;
    const nextSeasonLabel = nextSeason ? nextSeason.name : "Noch keine Folge-Season";
    const monthCount = new Set(trainingDates.map((dateValue) => String(dateValue || "").slice(0, 7)).filter(Boolean)).size;
    const weekdayMap = new Map();
    trainingDates.forEach((dateValue) => {
      const weekday = getWeekdayLabelFromDate(dateValue);
      weekdayMap.set(weekday, (weekdayMap.get(weekday) || 0) + 1);
    });
    const weekdaySummary = Array.from(weekdayMap.entries())
      .slice(0, 4)
      .map(([weekday, count]) => `${weekday} · ${count}x`);
    const previewDates = trainingDates.slice(0, 4);
    const remainingPreviewCount = Math.max(trainingDates.length - previewDates.length, 0);
    card.innerHTML = `
      <div class="season-card-head">
        <div>
          <h3>${escapeHtml(season.name)}</h3>
          <p class="stat-meta">${escapeHtml(dateRangeLabel)}</p>
        </div>
        <div class="course-status-grid">
          <span class="course-status-pill course-status-pill-info">${escapeHtml(season.status)}</span>
          ${isFocused ? '<span class="course-status-pill">im Fokus</span>' : ""}
          <span class="course-status-pill">${bookings.length} Buchungen</span>
          <span class="course-status-pill">${trainingDates.length} Termine</span>
        </div>
      </div>
      <div class="season-card-summary">
        <div class="season-card-summary-item">
          <strong>Nächste Folge-Season</strong>
          <span>${escapeHtml(nextSeasonLabel)}</span>
        </div>
        <div class="season-card-summary-item">
          <strong>Datumsfenster</strong>
          <span>${escapeHtml(season.start_date)} bis ${escapeHtml(season.end_date)}</span>
        </div>
        <div class="season-card-summary-item">
          <strong>Trainingsrhythmus</strong>
          <span>${weekdaySummary.length ? escapeHtml(weekdaySummary.join(" · ")) : "Noch keine Trainingstage"}</span>
        </div>
        <div class="season-card-summary-item">
          <strong>Kalenderumfang</strong>
          <span>${monthCount || 0} Monate · ${trainingDates.length} Termine</span>
        </div>
      </div>
    `;

    const previewBlock = document.createElement("div");
    previewBlock.className = "season-preview-block";
    previewBlock.innerHTML = `
      <div class="season-preview-head">
        <strong>Schnellüberblick</strong>
        <span class="stat-meta">Die ersten Termine auf einen Blick</span>
      </div>
    `;
    const previewChips = document.createElement("div");
    previewChips.className = "season-preview-chips";
    if (!previewDates.length) {
      const emptyPreview = document.createElement("span");
      emptyPreview.className = "season-preview-chip is-muted";
      emptyPreview.textContent = "Noch keine Termine";
      previewChips.appendChild(emptyPreview);
    } else {
      previewDates.forEach((dateValue) => {
        const chip = document.createElement("span");
        chip.className = "season-preview-chip";
        chip.textContent = `${getWeekdayLabelFromDate(dateValue)}, ${formatCompactDateLabel(dateValue)}`;
        previewChips.appendChild(chip);
      });
      if (remainingPreviewCount > 0) {
        const moreChip = document.createElement("span");
        moreChip.className = "season-preview-chip is-muted";
        moreChip.textContent = `+${remainingPreviewCount} weitere`;
        previewChips.appendChild(moreChip);
      }
    }
    previewBlock.appendChild(previewChips);
    card.appendChild(previewBlock);

    const schedule = renderSeasonTrainingSchedule(trainingDates);
    const scheduleDetails = document.createElement("details");
    scheduleDetails.className = "season-card-details";
    if (season.status === "aktiv" || isFocused) {
      scheduleDetails.open = true;
    }
    scheduleDetails.innerHTML = `
      <summary>Kalender & konkrete Termine · ${trainingDates.length} Termine in ${monthCount || 0} Monaten</summary>
    `;
    scheduleDetails.appendChild(schedule);
    card.appendChild(scheduleDetails);

    if (season.status === "aktiv") {
      const addDateRow = document.createElement("div");
      addDateRow.className = "season-extra-date-row";
      addDateRow.innerHTML = `
        <label>
          <span>Nachholtermin hinzufügen</span>
          <input type="date" class="season-extra-date-input">
        </label>
        <button type="button" class="ghost season-extra-date-btn">Trainingstag hinzufügen</button>
      `;
      const dateInput = addDateRow.querySelector(".season-extra-date-input");
      const addButton = addDateRow.querySelector(".season-extra-date-btn");
      addButton.addEventListener("click", async () => {
        await handleSeasonExtraDateAdd(season, String(dateInput?.value || "").trim());
      });
      card.appendChild(addDateRow);
    }

    const actions = document.createElement("div");
    actions.className = "stat-card-actions season-card-actions";
    const selectBtn = document.createElement("button");
    selectBtn.type = "button";
    selectBtn.className = "ghost";
    selectBtn.textContent = "Als aktive Season nutzen";
    selectBtn.addEventListener("click", () => {
      state.selectedSeasonId = season.id;
      render();
      scrollToSection("#bookingPanel");
    });
    actions.appendChild(selectBtn);

    const editBtn = document.createElement("button");
    editBtn.type = "button";
    editBtn.className = "ghost";
    editBtn.textContent = "Bearbeiten";
    editBtn.addEventListener("click", () => {
      openSeasonEdit(season);
    });
    actions.appendChild(editBtn);

    const carryOverBtn = document.createElement("button");
    carryOverBtn.type = "button";
    carryOverBtn.className = "primary";
    carryOverBtn.textContent = "Teilnehmer übernehmen";
    carryOverBtn.addEventListener("click", async () => {
      await handleSeasonCarryOverIntoExisting(season);
    });
    actions.appendChild(carryOverBtn);

    if (season.status !== "aktiv") {
      const activateBtn = document.createElement("button");
      activateBtn.type = "button";
      activateBtn.className = "ghost";
      activateBtn.textContent = "Aktiv setzen";
      activateBtn.addEventListener("click", async () => {
        await handleSeasonStatusUpdate(season, "aktiv");
      });
      actions.appendChild(activateBtn);
    }

    card.appendChild(actions);

    const secondaryActions = document.createElement("details");
    secondaryActions.className = "season-secondary-actions";
    secondaryActions.innerHTML = `
      <summary>Weitere Aktionen</summary>
    `;
    const secondaryActionList = document.createElement("div");
    secondaryActionList.className = "stat-card-actions season-card-actions season-card-actions-secondary";

    const duplicateBtnSecondary = document.createElement("button");
    duplicateBtnSecondary.type = "button";
    duplicateBtnSecondary.className = "ghost";
    duplicateBtnSecondary.textContent = "Season duplizieren";
    duplicateBtnSecondary.addEventListener("click", async () => {
      await handleSeasonDuplicate(season, false);
    });
    secondaryActionList.appendChild(duplicateBtnSecondary);

    if (season.status !== "abgeschlossen") {
      const archiveBtn = document.createElement("button");
      archiveBtn.type = "button";
      archiveBtn.className = "danger";
      archiveBtn.textContent = "Season abschließen";
      archiveBtn.addEventListener("click", async () => {
        await handleSeasonArchive(season);
      });
      secondaryActionList.appendChild(archiveBtn);
    }

    const deleteBtn = document.createElement("button");
    deleteBtn.type = "button";
    deleteBtn.className = "danger";
    deleteBtn.textContent = "Season löschen";
    deleteBtn.addEventListener("click", async () => {
      await handleSeasonDelete(season);
    });
    secondaryActionList.appendChild(deleteBtn);

    secondaryActions.appendChild(secondaryActionList);
    card.appendChild(secondaryActions);
    seasonList.appendChild(card);
  });
}

async function handleSeasonExtraDateAdd(season, dateValue) {
  if (!season || !dateValue) {
    notify("Bitte zuerst ein Datum für den Nachholtermin wählen.", true);
    return;
  }

  if (!state.supabase || !state.session?.user?.id) {
    return;
  }

  const payload = buildSeasonSessionPayload(dateValue, dateValue, season.id, [dateValue]).filter((entry) => {
    return !state.sessions.some((session) => session.course_id === entry.course_id && session.session_date === entry.session_date);
  });

  if (!payload.length) {
    notify("Für dieses Datum gibt es entweder keinen passenden Kurstag oder der Termin ist bereits angelegt.", true);
    return;
  }

  const sessionResult = await state.supabase
    .from("attendance_sessions")
    .insert(payload)
    .select("id, course_id, session_date, season_id");

  if (sessionResult.error && !String(sessionResult.error.message || "").toLowerCase().includes("duplicate")) {
    notify(getFriendlySupabaseMessage(sessionResult.error, "Nachholtermin konnte nicht angelegt werden."), true);
    return;
  }

  const nextStartDate = season.start_date && season.start_date < dateValue ? season.start_date : dateValue;
  const nextEndDate = season.end_date && season.end_date > dateValue ? season.end_date : dateValue;
  let updatedSeason = season;

  if (nextStartDate !== season.start_date || nextEndDate !== season.end_date) {
    const seasonUpdateResult = await state.supabase
      .from("seasons")
      .update({
        start_date: nextStartDate,
        end_date: nextEndDate,
      })
      .eq("id", season.id);

    if (seasonUpdateResult.error) {
      notify(getFriendlySupabaseMessage(seasonUpdateResult.error, "Nachholtermin wurde angelegt, aber der Season-Zeitraum konnte nicht angepasst werden."), true);
    } else {
      updatedSeason = {
        ...season,
        start_date: nextStartDate,
        end_date: nextEndDate,
      };
      state.seasons = state.seasons.map((entry) => entry.id === season.id ? updatedSeason : entry);
    }
  }

  if (sessionResult.data?.length) {
    state.sessions = [
      ...sessionResult.data,
      ...state.sessions.filter((entry) => !sessionResult.data.some((inserted) => inserted.id === entry.id)),
    ].sort((left, right) => String(left.session_date || "").localeCompare(String(right.session_date || "")));
  }

  render();
  notify(`Nachholtermin für ${updatedSeason.name} am ${formatDateLabel(dateValue)} wurde angelegt.`);
  await refreshVisibleData({ context: "Season extra date refresh", silent: true });
}

function renderSeasonTrainingSchedule(trainingDates) {
  const wrapper = document.createElement("div");
  wrapper.className = "season-schedule";

  if (!trainingDates.length) {
    const empty = document.createElement("p");
    empty.className = "stat-meta";
    empty.textContent = "Noch keine Termine erzeugt";
    wrapper.appendChild(empty);
    return wrapper;
  }

  const groupedByMonth = new Map();
  trainingDates.forEach((dateValue) => {
    const date = new Date(`${dateValue}T00:00:00`);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
    if (!groupedByMonth.has(key)) {
      groupedByMonth.set(key, []);
    }
    groupedByMonth.get(key).push(dateValue);
  });

  Array.from(groupedByMonth.entries()).forEach(([monthKey, monthDates]) => {
    wrapper.appendChild(renderSeasonCalendarMonth(monthKey, monthDates));
  });

  return wrapper;
}

function renderSeasonCalendarMonth(monthKey, trainingDates) {
  const [year, month] = monthKey.split("-").map(Number);
  const section = document.createElement("div");
  section.className = "season-calendar";

  const title = document.createElement("strong");
  title.className = "season-calendar-title";
  title.textContent = new Intl.DateTimeFormat("de-DE", { month: "long", year: "numeric" }).format(new Date(year, month - 1, 1));
  section.appendChild(title);

  const weekdays = document.createElement("div");
  weekdays.className = "season-calendar-weekdays";
  ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"].forEach((label) => {
    const weekdayCell = document.createElement("span");
    weekdayCell.textContent = label;
    weekdays.appendChild(weekdayCell);
  });
  section.appendChild(weekdays);

  const grid = document.createElement("div");
  grid.className = "season-calendar-grid";
  const firstDate = new Date(year, month - 1, 1);
  const daysInMonth = new Date(year, month, 0).getDate();
  const offset = (firstDate.getDay() + 6) % 7;
  const trainingSet = new Set(trainingDates);

  for (let index = 0; index < offset; index += 1) {
    const emptyCell = document.createElement("span");
    emptyCell.className = "season-calendar-day is-empty";
    grid.appendChild(emptyCell);
  }

  for (let day = 1; day <= daysInMonth; day += 1) {
    const dateValue = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    const dayCell = document.createElement("span");
    dayCell.className = `season-calendar-day${trainingSet.has(dateValue) ? " is-training" : ""}`;
    dayCell.textContent = String(day);
    if (trainingSet.has(dateValue)) {
      dayCell.title = formatDateLabel(dateValue);
    }
    grid.appendChild(dayCell);
  }

  section.appendChild(grid);

  const chips = document.createElement("div");
  chips.className = "season-schedule-chips";
  trainingDates.forEach((dateValue) => {
    const chip = document.createElement("span");
    chip.className = "season-schedule-chip";
    chip.textContent = `${getWeekdayLabelFromDate(dateValue)}, ${formatCompactDateLabel(dateValue)}`;
    chips.appendChild(chip);
  });
  section.appendChild(chips);

  return section;
}

function setSeasonFilter(filter) {
  state.seasonFilter = filter;
  render();
}

function renderSeasonBookings() {
  if (!bookingList) {
    return;
  }

  bookingList.innerHTML = "";

  if (!isAdmin()) {
    return;
  }

  if (bookingSearchInput && bookingSearchInput.value !== state.bookingSearch) {
    bookingSearchInput.value = state.bookingSearch;
  }
  if (bookingRenewalFilter && bookingRenewalFilter.value !== state.bookingRenewalFilter) {
    bookingRenewalFilter.value = state.bookingRenewalFilter;
  }
  if (bookingPackageFilter && bookingPackageFilter.value !== state.bookingPackageFilter) {
    bookingPackageFilter.value = state.bookingPackageFilter;
  }
  if (bookingSortSelect && bookingSortSelect.value !== state.bookingSort) {
    bookingSortSelect.value = state.bookingSort;
  }
  bookingQuickAllBtn?.classList.toggle("is-active", state.bookingRenewalFilter === "all" && state.bookingPackageFilter === "all");
  bookingQuickRenewalBtn?.classList.toggle("is-active", state.bookingRenewalFilter === "open");
  bookingQuickTrainBtn?.classList.toggle("is-active", state.bookingPackageFilter === "1x TRAIN");
  bookingQuickBeatBtn?.classList.toggle("is-active", state.bookingPackageFilter === "2x BEAT");
  bookingQuickRepeatBtn?.classList.toggle("is-active", state.bookingPackageFilter === "3x REPEAT");

  const visibleBookings = getVisibleSeasonBookings();
  const baseGroups = groupSeasonBookingsByContact(visibleBookings);
  let groupedBookings = sortBookingGroups(getFilteredBookingGroups(visibleBookings));
  const filtersAreActive = Boolean(
    String(state.bookingSearch || "").trim()
    || state.bookingRenewalFilter !== "all"
    || state.bookingPackageFilter !== "all"
  );

  if (!visibleBookings.length) {
    updateBookingTableActiveInfo();
    bookingList.appendChild(emptyStateTemplate.content.cloneNode(true));
    return;
  }

  if (!groupedBookings.length && !filtersAreActive) {
    groupedBookings = sortBookingGroups(baseGroups);
  }

  updateBookingTableActiveInfo();

  if (!groupedBookings.length) {
    const empty = document.createElement("article");
    empty.className = "empty-state";
    empty.innerHTML = "<p>Keine Teilnehmer passen zu den aktuellen Filtern.</p>";
    bookingList.appendChild(empty);
    return;
  }

  const tableWrap = document.createElement("div");
  tableWrap.className = "booking-table-wrap";
  const table = document.createElement("table");
  table.className = "exercise-table booking-table";
  table.innerHTML = `
    <thead>
      <tr>
        <th>Teilnehmer</th>
        <th>Telefon</th>
        <th>Aktuelle Season</th>
        <th>Buchungen</th>
        <th>Level-Up</th>
        <th>BEAT-OUTs</th>
        <th>Gratis-Seasons</th>
        <th>Status</th>
        <th>Aktion</th>
      </tr>
    </thead>
  `;
  const tbody = document.createElement("tbody");

  groupedBookings.forEach((group, index) => {
    const latestBooking = group.bookings[0];
    const latestSeason = state.seasons.find((entry) => entry.id === latestBooking?.season_id);
    const latestContactMeta = getContactStatusMeta(latestBooking?.contact_status);
    const latestRewardStatus = latestBooking ? getFreeSeasonRewardStatus(latestBooking) : null;
    const latestLevelStatus = latestBooking ? getLevelUpStatus(latestBooking) : null;
    const totalBeatOuts = group.bookings.reduce((sum, booking) => sum + getBeatOutUsageForBooking(booking.id).used, 0);
    const phone = group.phone || latestBooking?.phone || "";
    const renewalMissing = isRenewalMissingForBookingGroup(group);
    const summaryRow = document.createElement("tr");
    summaryRow.className = `booking-table-row${renewalMissing ? " booking-table-row-highlight" : ""}`;
    summaryRow.innerHTML = `
      <td>
        <strong>${escapeHtml(group.fullName)}</strong>
        <div class="stat-meta">${group.bookings.length} ${group.bookings.length === 1 ? "Season-Buchung" : "Season-Buchungen"}</div>
      </td>
      <td>${phone ? escapeHtml(phone) : "<span class=\"stat-meta\">–</span>"}</td>
      <td>${latestSeason ? escapeHtml(latestSeason.name) : "–"}</td>
      <td>${escapeHtml(String(group.bookings.length))}</td>
      <td>${latestLevelStatus ? `${escapeHtml(String(latestLevelStatus.totalPoints))} <span class="stat-meta">Punkte</span>` : "–"}</td>
      <td>${escapeHtml(String(totalBeatOuts))}</td>
      <td>${latestRewardStatus ? `${escapeHtml(String(latestRewardStatus.availableRewards))} <span class="stat-meta">verfügbar</span>` : "–"}</td>
      <td>
        <span class="status-pill ${escapeHtml(latestContactMeta.tone)}">${escapeHtml(latestContactMeta.label)}</span>
        <div class="stat-meta">${renewalMissing ? "Verlängerung offen" : "Verlängerung vorhanden"}</div>
      </td>
      <td></td>
    `;

    const actionCell = summaryRow.lastElementChild;
    const actionWrap = document.createElement("div");
    actionWrap.className = "mini-actions table-actions";

    const detailRow = document.createElement("tr");
    detailRow.className = "hidden";
    const detailCell = document.createElement("td");
    detailCell.colSpan = 9;
    detailCell.className = "booking-table-detail-cell";
    const detailPanel = document.createElement("div");
    detailPanel.className = "booking-table-detail";
    group.bookings.forEach((booking) => {
      detailPanel.appendChild(createBookingHistoryRow(booking));
    });
    detailCell.appendChild(detailPanel);
    detailRow.appendChild(detailCell);

    const detailBtn = document.createElement("button");
    detailBtn.type = "button";
    detailBtn.className = "ghost";
    detailBtn.textContent = "Verlauf";
    detailBtn.setAttribute("aria-expanded", "false");
    detailBtn.addEventListener("click", () => {
      const isOpen = !detailRow.classList.contains("hidden");
      detailRow.classList.toggle("hidden", isOpen);
      detailBtn.textContent = isOpen ? "Verlauf" : "Verlauf ausblenden";
      detailBtn.setAttribute("aria-expanded", String(!isOpen));
    });
    actionWrap.appendChild(detailBtn);

    const profileBtn = document.createElement("button");
    profileBtn.type = "button";
    profileBtn.className = "ghost";
    profileBtn.textContent = "Profil";
    profileBtn.addEventListener("click", () => {
      const linkedParticipants = state.participants.filter((participant) => participant.season_booking_id === latestBooking?.id);
      openParticipantProfile(linkedParticipants[0]?.id || null, latestBooking?.id || null);
    });
    actionWrap.appendChild(profileBtn);

    actionCell?.appendChild(actionWrap);
    trainingManagement.decorate(summaryRow.querySelector('td'),latestBooking?.id);
    tbody.appendChild(summaryRow);
    tbody.appendChild(detailRow);
  });

  table.appendChild(tbody);
  tableWrap.appendChild(table);
  bookingList.appendChild(tableWrap);
}

function createBookingHistoryRow(booking) {
  const season = state.seasons.find((entry) => entry.id === booking.season_id);
  const beatOutUsage = getBeatOutUsageForBooking(booking.id);
  const rewardStatus = getFreeSeasonRewardStatus(booking);
  const levelUpStatus = getLevelUpStatus(booking);
  const contactMeta = getContactStatusMeta(booking.contact_status);
  const row = document.createElement("div");
  row.className = "booking-history-row";
  row.innerHTML = `
    <div class="booking-history-row-copy">
      <strong>${season ? escapeHtml(season.name) : "Ohne Season"}</strong>
      <div class="booking-history-row-meta">
        <span class="course-status-pill">${escapeHtml(booking.package_type)}</span>
        <span class="course-status-pill course-status-pill-info">${escapeHtml(formatSelectedDays(booking.selected_days))}</span>
        ${booking.start_date ? `<span class="course-status-pill">Start ab: ${escapeHtml(formatCompactDateLabel(booking.start_date))}</span>` : ""}
      </div>
      <div class="stat-meta">Level-Up: ${booking.counts_for_level_up !== false ? "zählt" : "zählt nicht"} • Stand gesamt: ${levelUpStatus.totalPoints}</div>
      <div class="stat-meta">BEAT-OUTS: ${beatOutUsage.used}/${beatOutUsage.limit} • Gratis-Season: ${rewardStatus.availableRewards} verfügbar | ${rewardStatus.redeemedRewards} eingelöst</div>
    </div>
  `;

  const rowActions = document.createElement("div");
  rowActions.className = "mini-actions booking-history-actions";

  const contactBtn = document.createElement("button");
  contactBtn.type = "button";
  contactBtn.className = "ghost";
  contactBtn.textContent = `Kontakt: ${contactMeta.label}`;
  contactBtn.addEventListener("click", async () => {
    await updateBookingContactStatus(booking);
  });
  rowActions.appendChild(contactBtn);

  const levelUpBtn = document.createElement("button");
  levelUpBtn.type = "button";
  levelUpBtn.className = booking.counts_for_level_up !== false ? "ghost" : "danger";
  levelUpBtn.textContent = booking.counts_for_level_up !== false ? "Level-Up: zählt" : "Level-Up: aus";
  levelUpBtn.addEventListener("click", async () => {
    await toggleBookingLevelUpCount(booking);
  });
  rowActions.appendChild(levelUpBtn);

  const editBtn = document.createElement("button");
  editBtn.type = "button";
  editBtn.className = "ghost";
  editBtn.textContent = "Bearbeiten";
  editBtn.addEventListener("click", () => {
    openBookingEdit(booking);
  });
  rowActions.appendChild(editBtn);

  const profileBtn = document.createElement("button");
  profileBtn.type = "button";
  profileBtn.className = "ghost";
  profileBtn.textContent = "Profil";
  profileBtn.addEventListener("click", () => {
    const linkedParticipants = state.participants.filter((participant) => participant.season_booking_id === booking.id);
    openParticipantProfile(linkedParticipants[0]?.id || null, booking.id);
  });
  rowActions.appendChild(profileBtn);

  const carryBtn = document.createElement("button");
  carryBtn.type = "button";
  carryBtn.className = "ghost";
  carryBtn.textContent = "Verlängern";
  carryBtn.addEventListener("click", async () => {
    if (season) {
      await handleCarryOverBookingToNextSeason(booking, season);
    }
  });
  rowActions.appendChild(carryBtn);

  const redeemBtn = document.createElement("button");
  redeemBtn.type = "button";
  redeemBtn.className = rewardStatus.availableRewards > 0 ? "primary" : "ghost";
  redeemBtn.textContent = rewardStatus.availableRewards > 0 ? "Gratis-Season einlösen" : "Keine Gratis-Season";
  redeemBtn.disabled = rewardStatus.availableRewards <= 0;
  redeemBtn.addEventListener("click", async () => {
    await redeemFreeSeasonForBooking(booking);
  });
  rowActions.appendChild(redeemBtn);

  const deleteBtn = document.createElement("button");
  deleteBtn.type = "button";
  deleteBtn.className = "danger";
  deleteBtn.textContent = "Löschen";
  deleteBtn.addEventListener("click", async () => {
    await handleBookingDelete(booking);
  });
  rowActions.appendChild(deleteBtn);

  row.appendChild(rowActions);
  return row;
}


function renderTrainerSelect() {
  trainerSelect.innerHTML = "";

  const emptyOption = document.createElement("option");
  emptyOption.value = "";
  emptyOption.textContent = "Nicht zugewiesen";
  trainerSelect.appendChild(emptyOption);

  if (state.trainers.length) {
    const authGroup = document.createElement("optgroup");
    authGroup.label = "Mit Login";

    state.trainers.forEach((trainer) => {
      const option = document.createElement("option");
      option.value = `auth:${trainer.user_id}`;
      option.textContent = `${trainer.full_name} (${trainer.role})`;
      authGroup.appendChild(option);
    });

    trainerSelect.appendChild(authGroup);
  }

  const manualEntries = state.trainerDirectory.filter((entry) => !entry.linked_user_id);
  if (manualEntries.length) {
    const manualGroup = document.createElement("optgroup");
    manualGroup.label = "Manuell eingetragen";

    manualEntries.forEach((entry) => {
      const option = document.createElement("option");
      option.value = `directory:${entry.id}`;
      option.textContent = entry.full_name;
      manualGroup.appendChild(option);
    });

    trainerSelect.appendChild(manualGroup);
  }
}

function renderTrainerDirectory() {
  trainerDirectoryList.innerHTML = "";

  if (!isAdmin()) {
    return;
  }

  if (!state.trainerDirectory.length) {
    trainerDirectoryList.appendChild(emptyStateTemplate.content.cloneNode(true));
    return;
  }

  state.trainerDirectory.forEach((entry) => {
    const accessState = getTrainerAccessState(entry);
    const latestInvite = getLatestInviteForTrainer(entry);
    const card = document.createElement("article");
    card.className = "stat-card";
    card.innerHTML = `
      <h3>${escapeHtml(entry.full_name)}</h3>
      <p class="stat-meta">${entry.email ? escapeHtml(entry.email) : "Keine E-Mail"}</p>
      <p class="stat-meta">${entry.phone ? escapeHtml(entry.phone) : "Keine Telefonnummer"}</p>
      <p class="stat-meta">Status: ${escapeHtml(accessState.label)}</p>
    `;

    if (!entry.linked_user_id && entry.email) {
      const actions = document.createElement("div");
      actions.className = "stat-card-actions";

      const regenerateBtn = document.createElement("button");
      regenerateBtn.type = "button";
      regenerateBtn.className = "ghost";
      regenerateBtn.textContent = "Zugang neu erzeugen";
      regenerateBtn.addEventListener("click", async () => {
        await handleTrainerInviteRegenerate(entry);
      });

      actions.appendChild(regenerateBtn);
      if (latestInvite?.active) {
        const mailBtn = document.createElement("button");
        mailBtn.type = "button";
        mailBtn.className = "secondary";
        mailBtn.textContent = "E-Mail vorbereiten";
        mailBtn.addEventListener("click", () => {
          openTrainerInviteEmailDraft(entry, latestInvite);
        });
        actions.appendChild(mailBtn);
      }
      const deleteBtn = document.createElement("button");
      deleteBtn.type = "button";
      deleteBtn.className = "danger";
      deleteBtn.textContent = "Trainer löschen";
      deleteBtn.addEventListener("click", async () => {
        await handleTrainerDirectoryDelete(entry);
      });
      actions.appendChild(deleteBtn);
      card.appendChild(actions);
    } else if (!entry.linked_user_id) {
      const actions = document.createElement("div");
      actions.className = "stat-card-actions";
      const deleteBtn = document.createElement("button");
      deleteBtn.type = "button";
      deleteBtn.className = "danger";
      deleteBtn.textContent = "Trainer löschen";
      deleteBtn.addEventListener("click", async () => {
        await handleTrainerDirectoryDelete(entry);
      });
      actions.appendChild(deleteBtn);
      card.appendChild(actions);
    }

    trainerDirectoryList.appendChild(card);
  });
}

function renderInvites() {
  inviteList.innerHTML = "";
  inviteOutput.classList.toggle("hidden", !isAdmin() || !copyInviteLinkBtn.dataset.inviteLink);

  if (!isAdmin()) {
    return;
  }

  if (!state.invites.length) {
    inviteList.appendChild(emptyStateTemplate.content.cloneNode(true));
    return;
  }

  state.invites.forEach((invite) => {
    const card = document.createElement("article");
    card.className = "stat-card";
    card.innerHTML = `
      <h3>${escapeHtml(invite.code)}</h3>
      <p class="stat-meta">Rolle: ${escapeHtml(invite.role)}</p>
      <p class="stat-meta">${invite.active ? "Aktiv" : "Verwendet"}</p>
    `;
    inviteList.appendChild(card);
  });
}

function renderTrialCourseSelect() {
  renderSingleSessionSelect(trialCourseSelect);
}

function renderDropInSessionSelect(preferredSessionId = dropInSessionSelect?.value) {
  const options = state.sessions.filter((session) => {
    const course = state.courses.find((entry) => entry.id === session.course_id);
    return course && canEditCourse(course) && isSessionAlignedWithCourse(session)
      && (session.session_date >= getToday() || session.id === preferredSessionId);
  }).sort((a, b) => a.session_date.localeCompare(b.session_date)
    || String(state.courses.find((c) => c.id === a.course_id)?.time || "").localeCompare(String(state.courses.find((c) => c.id === b.course_id)?.time || "")));
  renderSingleSessionSelect(dropInSessionSelect, options);
  if (options.some((session) => session.id === preferredSessionId)) dropInSessionSelect.value = preferredSessionId;
}

function renderSingleSessionSelect(selectElement, sessionOptions = getTrialSessionOptions(getPreferredTrialSeasonId())) {
  if (!selectElement) {
    return;
  }
  selectElement.innerHTML = "";
  const preferredSeasonId = getPreferredTrialSeasonId();

  if (!sessionOptions.length) {
    const option = document.createElement("option");
    option.value = "";
    option.textContent = preferredSeasonId
      ? "Keine Termine in aktueller oder kommender Season"
      : "Keine kommenden Termine verfügbar";
    selectElement.appendChild(option);
    return;
  }

  const groupedSessions = new Map();
  sessionOptions.forEach((session) => {
    const season = session.season_id
      ? state.seasons.find((entry) => entry.id === session.season_id) || null
      : null;
    const key = season?.id || "no-season";
    const label = season?.name || "Weitere Termine";
    if (!groupedSessions.has(key)) {
      groupedSessions.set(key, { label, sessions: [] });
    }
    groupedSessions.get(key).sessions.push(session);
  });

  Array.from(groupedSessions.values()).forEach((group) => {
    const container = document.createElement("optgroup");
    container.label = group.label;

    group.sessions.forEach((session) => {
      const course = state.courses.find((entry) => entry.id === session.course_id);
      if (!course) {
        return;
      }
      const option = document.createElement("option");
      option.value = session.id;
      option.textContent = `${formatDateLabel(session.session_date)} | ${course.name} (${course.weekday}${course.time ? `, ${course.time} Uhr` : ""})`;
      container.appendChild(option);
    });

    if (container.childElementCount) {
      selectElement.appendChild(container);
    }
  });
}

function arrangeParticipantBookingRow(card) {
  card.classList.add('participant-booking-row');
  card.setAttribute('role','listitem');
  const identity = document.createElement('div');
  identity.className = 'participant-booking-identity';
  const details = document.createElement('div');
  details.className = 'participant-booking-details';
  const paragraphs = [...card.children].filter(child => child.matches('p'));
  const isTrial = Boolean(card.querySelector('[data-trial-action]'));
  const contactIndices = isTrial ? [2,3] : [1,2];
  const contact = document.createElement('details');
  contact.className = 'participant-contact-details';
  const contactSummary = document.createElement('summary');
  contactSummary.textContent = 'Details · Kontakt';
  contact.appendChild(contactSummary);
  contactIndices.forEach(index => { if (paragraphs[index]) contact.appendChild(paragraphs[index]); });
  const status = paragraphs.at(-1);
  if (status) {
    status.classList.add('participant-booking-status');
    const label = status.textContent.replace(/^Status:\s*/,'').trim();
    status.textContent = label;
    status.dataset.participationStatus = label === 'teilgenommen' ? 'present' : label === 'abgesagt' ? 'absent' : label === 'gebucht' ? 'booked' : 'open';
  }
  [...card.children].forEach(child => {
    if (child.matches('h3, span')) identity.appendChild(child);
    else if (child === status) identity.appendChild(child);
    else if (child.matches('p')) details.appendChild(child);
  });
  details.appendChild(contact);
  card.prepend(identity, details);
  const actions = card.querySelector('.trial-actions');
  if (actions) {
    const menu = document.createElement('details');
    menu.className = 'participant-row-actions';
    const summary = document.createElement('summary');
    summary.textContent = 'Aktionen';
    menu.append(summary, actions);
    card.appendChild(menu);
  }
}

function renderTrials() {
  trialCards.innerHTML = "";

  if (!state.trialRequests.length) {
    trialCards.appendChild(emptyStateTemplate.content.cloneNode(true));
    return;
  }

  state.trialRequests.forEach((trial) => {
    const course = state.courses.find((entry) => entry.id === trial.course_id);
    const session = trial.attendance_session_id
      ? state.sessions.find((entry) => entry.id === trial.attendance_session_id) || null
      : null;
    const season = session?.season_id
      ? state.seasons.find((entry) => entry.id === session.season_id) || null
      : null;
    const trialMeta = session
      ? `${formatDateLabel(session.session_date)} | ${course ? escapeHtml(course.name) : "Kein Kurs"}`
      : course
        ? escapeHtml(course.name)
        : "Kein Termin";
    const pipelineMeta = getTrialPipelineMeta(trial);
    const card = document.createElement("article");
    card.className = "stat-card";
    card.innerHTML = `
      <h3>${escapeHtml(trial.full_name)}</h3>
      <p class="stat-meta">${trialMeta}</p>
      <p class="stat-meta">${season ? escapeHtml(season.name) : "Ohne Season-Zuordnung"}</p>
      <p class="stat-meta">${trial.email ? escapeHtml(trial.email) : "Keine E-Mail"}</p>
      <p class="stat-meta">${trial.phone ? escapeHtml(trial.phone) : "Keine Telefonnummer"}</p>
      <p class="stat-meta">Status: ${escapeHtml(trial.status)}</p>
      <div class="trial-pipeline">
        <span class="status-pill ${escapeHtml(pipelineMeta.tone)}">${escapeHtml(pipelineMeta.label)}</span>
        <span class="stat-meta">${escapeHtml(pipelineMeta.meta)}</span>
      </div>
      <div class="trial-actions">
        <button type="button" class="${trial.status === "gebucht" ? "primary" : "ghost"}" data-trial-action="booked" aria-pressed="${trial.status === "gebucht"}">Gebucht</button>
        <button type="button" class="${trial.status === "teilgenommen" ? "primary" : "ghost"}" data-trial-action="attended" aria-pressed="${trial.status === "teilgenommen"}">${trial.status === "teilgenommen" ? "✓ Teilgenommen" : "Teilgenommen"}</button>
        <button type="button" class="ghost" data-trial-action="move">Umbuchen</button>
        <button type="button" class="primary" data-trial-action="convert">Konvertieren</button>
        <button type="button" class="danger" data-trial-action="delete">Löschen</button>
      </div>
    `;

    arrangeParticipantBookingRow(card);
    card.querySelector('[data-trial-action="booked"]').addEventListener("click", async () => {
      await updateTrialStatus(trial.id, "gebucht");
    });
    card.querySelector('[data-trial-action="attended"]').addEventListener("click", async () => {
      await updateTrialStatus(trial.id, "teilgenommen");
    });
    card.querySelector('[data-trial-action="move"]').addEventListener("click", async () => {
      await openTrialMoveModal(trial);
    });
    card.querySelector('[data-trial-action="convert"]').addEventListener("click", async () => {
      await convertTrialToParticipant(trial);
    });
    card.querySelector('[data-trial-action="delete"]').addEventListener("click", async () => {
      await handleTrialDelete(trial);
    });

    trialCards.appendChild(card);
  });
}

function renderDropIns() {
  dropInCards.innerHTML = "";

  if (toggleArchivedDropInsBtn) {
    toggleArchivedDropInsBtn.textContent = state.showArchivedDropIns ? "Archiv ausblenden" : "Archiv anzeigen";
  }

  const provider = document.querySelector("#dropInProviderFilter")?.value || "all";
  const unfilteredDropIns = state.showArchivedDropIns
    ? state.dropInBookings
    : state.dropInBookings.filter((entry) => !entry.archived_at);
  const visibleDropIns = unfilteredDropIns.filter((entry) => provider === "all" || (entry.booking_provider || "dropin") === provider);

  if (!visibleDropIns.length) {
    dropInCards.appendChild(emptyStateTemplate.content.cloneNode(true));
    return;
  }

  visibleDropIns.forEach((dropIn) => {
    const pipelineMeta = getDropInPipelineMeta(dropIn);
    const session = dropIn.attendance_session_id
      ? state.sessions.find((entry) => entry.id === dropIn.attendance_session_id) || null
      : null;
    const isPast = Boolean(session?.session_date && session.session_date < getToday());
    const isArchived = Boolean(dropIn.archived_at);
    const card = document.createElement("article");
    card.className = "stat-card";
    card.innerHTML = `
      <h3>${escapeHtml(dropIn.full_name)}</h3>
      <span class="status-pill status-pill-info">${escapeHtml(getSingleBookingLabel(dropIn))}</span>
      <p class="stat-meta">${escapeHtml(formatDropInSessionLabel(dropIn))}</p>
      <p class="stat-meta">${dropIn.email ? escapeHtml(dropIn.email) : "Keine E-Mail"}</p>
      <p class="stat-meta">${dropIn.phone ? escapeHtml(dropIn.phone) : "Keine Telefonnummer"}</p>
      <p class="stat-meta">Status: ${escapeHtml(dropIn.status)}</p>
      <div class="trial-pipeline">
        <span class="status-pill ${escapeHtml(pipelineMeta.tone)}">${escapeHtml(pipelineMeta.label)}</span>
        <span class="stat-meta">${escapeHtml(isArchived ? "Archiviert" : pipelineMeta.meta)}</span>
      </div>
      <div class="trial-actions">
        <button type="button" class="ghost" data-dropin-action="repeat">Erneut einbuchen</button>
        <button type="button" class="ghost" data-dropin-action="attended">Teilgenommen</button>
        <button type="button" class="ghost" data-dropin-action="open">Zum Kurs</button>
        <button type="button" class="ghost" data-dropin-action="move">Umbuchen</button>
        ${isPast || isArchived ? `<button type="button" class="ghost" data-dropin-action="archive">${isArchived ? "Wiederherstellen" : "Archivieren"}</button>` : ""}
        <button type="button" class="danger" data-dropin-action="cancel">Löschen</button>
      </div>
    `;

    card.querySelector('[data-dropin-action="repeat"]').addEventListener("click", () => openSingleBookingForm(dropIn));
    card.querySelector('[data-dropin-action="attended"]').addEventListener("click", async () => {
      await updateDropInStatus(dropIn.id, "teilgenommen");
    });
    card.querySelector('[data-dropin-action="open"]').addEventListener("click", () => {
      openDropInInAttendance(dropIn);
    });
    card.querySelector('[data-dropin-action="move"]').addEventListener("click", async () => {
      await openDropInMoveModal(dropIn);
    });
    const archiveButton = card.querySelector('[data-dropin-action="archive"]');
    archiveButton?.addEventListener("click", async () => {
      await handleDropInArchive(dropIn, !isArchived);
    });
    card.querySelector('[data-dropin-action="cancel"]').addEventListener("click", async () => {
      await handleDropInDelete(dropIn);
    });

    arrangeParticipantBookingRow(card);
    dropInCards.appendChild(card);
  });
}

function showInviteOutput(code) {
  const link = buildInviteLink(code);
  inviteOutput.classList.remove("hidden");
  inviteOutputCode.textContent = code;
  inviteOutputLink.textContent = link;
  inviteOutputLink.href = link;
  copyInviteLinkBtn.dataset.inviteLink = link;
}

async function handleCopyInviteLink() {
  const link = copyInviteLinkBtn.dataset.inviteLink;
  if (!link) {
    notify("Es gibt noch keinen Einladungslink zum Kopieren.", true);
    return;
  }

  try {
    await navigator.clipboard.writeText(link);
    notify("Einladungslink wurde kopiert.");
  } catch (error) {
    notify("Link konnte nicht automatisch kopiert werden.", true);
  }
}

async function updateTrialStatus(trialId, status) {
  const { data, error } = await state.supabase
    .from("trial_requests")
    .update({ status })
    .eq("id", trialId)
    .select("id, status")
    .single();

  if (error) {
    notify(error.message, true);
    return;
  }

  if (!data || data.status !== status) {
    notify("Der Teilnahme-Status konnte nicht gespeichert werden. Bitte erneut versuchen.", true);
    return;
  }
  state.trialRequests = state.trialRequests.map((trial) => trial.id === trialId ? { ...trial, status: data.status } : trial);
  markOptimisticVisibility("trialRequests", 60000);
  render();
  notify(`Probetraining auf "${status}" gesetzt.`);
}

async function handleTrialDelete(trial) {
  if (!trial) {
    return;
  }

  const shouldDelete = window.confirm(`Probetraining von ${trial.full_name} wirklich löschen?`);
  if (!shouldDelete) {
    return;
  }

  const { error } = await state.supabase
    .from("trial_requests")
    .delete()
    .eq("id", trial.id);

  if (error) {
    notify(getFriendlySupabaseMessage(error, "Probetraining konnte nicht gelöscht werden."), true);
    return;
  }

  state.trialRequests = state.trialRequests.filter((entry) => entry.id !== trial.id);
  render();
  notify("Probetraining wurde gelöscht.");
}

async function updateDropInStatus(dropInId, status) {
  const { error } = await state.supabase
    .from("drop_in_bookings")
    .update({ status })
    .eq("id", dropInId);

  if (error) {
    notify(error.message, true);
    return;
  }

  await fetchSupportData();
  render();
  notify(`${getSingleBookingLabel(state.dropInBookings.find((entry) => entry.id === dropInId))} auf "${status}" gesetzt.`);
}

async function openTrialMoveModal(trial) {
  if (!trial || state.isOffline) {
    notify("Umbuchungen sind nur online möglich.", true);
    return;
  }

  if (!moveParticipantModal || !moveParticipantTargetCourse || !moveParticipantText) {
    notify("Umbuchungsfenster konnte nicht geöffnet werden.", true);
    return;
  }

  const currentSession = trial.attendance_session_id
    ? state.sessions.find((entry) => entry.id === trial.attendance_session_id) || null
    : null;
  if (!currentSession) {
    notify("Für dieses Probetraining ist noch kein gültiger Termin hinterlegt.", true);
    return;
  }

  const availableSessions = getAvailableStandaloneSessionTargets(currentSession.id, currentSession.season_id || null);
  if (!availableSessions.length) {
    notify("Aktuell gibt es keinen anderen passenden Termin zum Umbuchen.", true);
    return;
  }

  state.moveParticipantContext = {
    mode: "trial-session",
    trialId: trial.id,
    currentSessionId: currentSession.id,
    availableTargetSessionIds: availableSessions.map((entry) => entry.id),
  };

  if (moveParticipantTitle) {
    moveParticipantTitle.textContent = "Probetraining umbuchen";
  }
  if (moveParticipantTargetLabel) {
    moveParticipantTargetLabel.textContent = "Zieltermin";
  }
  if (moveParticipantSubmitBtn) {
    moveParticipantSubmitBtn.textContent = "Probetraining umbuchen";
  }
  moveParticipantText.textContent = `${trial.full_name} wird vom Termin am ${formatDateLabel(currentSession.session_date)} auf einen anderen konkreten Termin verschoben.`;
  moveParticipantTargetCourse.innerHTML = "";
  availableSessions.forEach((session) => {
    const course = state.courses.find((entry) => entry.id === session.course_id) || null;
    const option = document.createElement("option");
    option.value = session.id;
    option.textContent = `${formatDateLabel(session.session_date)} | ${course?.name || "Kurs"} (${course?.weekday || "Tag"}${course?.time ? `, ${course.time} Uhr` : ""})`;
    moveParticipantTargetCourse.appendChild(option);
  });
  moveParticipantModal.classList.remove("hidden");
}

async function openDropInMoveModal(dropIn) {
  if (!dropIn || state.isOffline) {
    notify("Umbuchungen sind nur online möglich.", true);
    return;
  }

  if (!moveParticipantModal || !moveParticipantTargetCourse || !moveParticipantText) {
    notify("Umbuchungsfenster konnte nicht geöffnet werden.", true);
    return;
  }

  const currentSession = dropIn.attendance_session_id
    ? state.sessions.find((entry) => entry.id === dropIn.attendance_session_id) || null
    : null;
  if (!currentSession) {
    notify("Für diese Einzelbuchung ist noch kein gültiger Termin hinterlegt.", true);
    return;
  }

  const availableSessions = getAvailableStandaloneSessionTargets(currentSession.id, currentSession.season_id || null);
  if (!availableSessions.length) {
    notify("Aktuell gibt es keinen anderen passenden Termin zum Umbuchen.", true);
    return;
  }

  state.moveParticipantContext = {
    mode: "dropin-session",
    dropInId: dropIn.id,
    currentSessionId: currentSession.id,
    availableTargetSessionIds: availableSessions.map((entry) => entry.id),
  };

  if (moveParticipantTitle) {
    moveParticipantTitle.textContent = `${getSingleBookingLabel(dropIn)} umbuchen`;
  }
  if (moveParticipantTargetLabel) {
    moveParticipantTargetLabel.textContent = "Zieltermin";
  }
  if (moveParticipantSubmitBtn) {
    moveParticipantSubmitBtn.textContent = `${getSingleBookingLabel(dropIn)} umbuchen`;
  }
  moveParticipantText.textContent = `${dropIn.full_name} wird vom Termin am ${formatDateLabel(currentSession.session_date)} auf einen anderen konkreten Termin verschoben.`;
  moveParticipantTargetCourse.innerHTML = "";
  availableSessions.forEach((session) => {
    const course = state.courses.find((entry) => entry.id === session.course_id) || null;
    const option = document.createElement("option");
    option.value = session.id;
    option.textContent = `${formatDateLabel(session.session_date)} | ${course?.name || "Kurs"} (${course?.weekday || "Tag"}${course?.time ? `, ${course.time} Uhr` : ""})`;
    moveParticipantTargetCourse.appendChild(option);
  });
  moveParticipantModal.classList.remove("hidden");
}

async function handleDropInArchive(dropIn, shouldArchive = true) {
  if (!dropIn) {
    return;
  }

  const updateResult = await state.supabase
    .from("drop_in_bookings")
    .update({ archived_at: shouldArchive ? new Date().toISOString() : null })
    .eq("id", dropIn.id);

  if (updateResult.error) {
    notify(getFriendlySupabaseMessage(updateResult.error, "Einzelbuchung konnte nicht archiviert werden."), true);
    return;
  }

  state.dropInBookings = state.dropInBookings.map((entry) => {
    return entry.id === dropIn.id
      ? { ...entry, archived_at: shouldArchive ? new Date().toISOString() : null }
      : entry;
  });
  renderDropIns();
  notify(shouldArchive ? "Einzelbuchung wurde archiviert." : "Einzelbuchung wurde wiederhergestellt.");
}

function getAvailableRenewalSeasons(sourceSeason) {
  if (!sourceSeason) {
    return [];
  }

  const sourceStart = new Date(`${sourceSeason.start_date}T00:00:00`).getTime();
  return state.seasons
    .filter((season) => season.id !== sourceSeason.id)
    .filter((season) => new Date(`${season.start_date}T00:00:00`).getTime() >= sourceStart)
    .sort((left, right) => new Date(`${left.start_date}T00:00:00`).getTime() - new Date(`${right.start_date}T00:00:00`).getTime());
}

async function handleCarryOverBookingToNextSeason(booking, sourceSeason) {
  if (!isAdmin() || !booking || !sourceSeason) {
    return;
  }

  if (!moveParticipantModal || !moveParticipantTargetCourse || !moveParticipantText) {
    return;
  }

  const availableSeasons = getAvailableRenewalSeasons(sourceSeason);
  if (!availableSeasons.length) {
    notify("Bitte lege zuerst eine Ziel-Season an, bevor du den Teilnehmer verlängerst.", true);
    return;
  }

  state.moveParticipantContext = {
    mode: "booking-renewal",
    bookingId: booking.id,
    sourceSeasonId: sourceSeason.id,
    availableSeasonIds: availableSeasons.map((season) => season.id),
  };

  if (moveParticipantTitle) {
    moveParticipantTitle.textContent = "Teilnehmer verlängern";
  }
  if (moveParticipantTargetLabel) {
    moveParticipantTargetLabel.textContent = "Ziel-Season";
  }
  if (moveParticipantSubmitBtn) {
    moveParticipantSubmitBtn.textContent = "In Season übernehmen";
  }

  moveParticipantText.textContent = `${booking.full_name} wird aus ${sourceSeason.name} in eine bereits angelegte Ziel-Season übernommen.`;
  moveParticipantTargetCourse.innerHTML = "";
  availableSeasons.forEach((season) => {
    const option = document.createElement("option");
    option.value = season.id;
    option.textContent = `${season.name} | ${formatDateLabel(season.start_date)} bis ${formatDateLabel(season.end_date)}`;
    moveParticipantTargetCourse.appendChild(option);
  });
  moveParticipantModal.classList.remove("hidden");
}

async function handleDropInDelete(dropIn) {
  if (!dropIn) {
    return;
  }
  const shouldDelete = window.confirm(`${getSingleBookingLabel(dropIn)}-Buchung von ${dropIn.full_name} wirklich stornieren?`);
  if (!shouldDelete) {
    return;
  }

  const { error } = await state.supabase
    .from("drop_in_bookings")
    .delete()
    .eq("id", dropIn.id);

  if (error) {
    notify(error.message, true);
    return;
  }

  await fetchSupportData();
  render();
  notify("Einzelbuchung wurde entfernt.");
}

async function convertTrialToParticipant(trial) {
  const session = trial.attendance_session_id
    ? state.sessions.find((entry) => entry.id === trial.attendance_session_id) || null
    : null;
  const course = trial.course_id
    ? state.courses.find((entry) => entry.id === trial.course_id) || null
    : null;

  let convertedParticipantId = null;

  if (session?.season_id && course) {
    const selectedDay = normalizeWeekdayLabel(course.weekday);
    const relevantCourses = resolveRelevantCoursesForDays([selectedDay]);
    if (!relevantCourses.ok) {
      notify(relevantCourses.message, true);
      return;
    }

    const bookingInsertResult = await state.supabase
      .from("season_bookings")
      .insert({
        season_id: session.season_id,
        full_name: trial.full_name,
        phone: trial.phone || null,
        package_type: "1x TRAIN",
        contact_status: "zugesagt",
        free_seasons_redeemed: 0,
        counts_for_level_up: true,
        selected_days: [selectedDay],
        start_date: session.session_date,
      })
      .select("id, season_id, full_name, phone, package_type, contact_status, free_seasons_redeemed, counts_for_level_up, selected_days, start_date, created_at")
      .single();

    if (bookingInsertResult.error) {
      notify(getFriendlySupabaseMessage(bookingInsertResult.error, "Probetraining konnte nicht in eine Buchung uebernommen werden."), true);
      return;
    }

    const participantSyncResult = await syncSeasonBookingParticipants({
      bookingId: bookingInsertResult.data.id,
      seasonId: session.season_id,
      fullName: trial.full_name,
      phone: trial.phone || "",
      selectedDays: [selectedDay],
      startDate: session.session_date,
      relevantCourses: relevantCourses.data,
    });

    if (!participantSyncResult.ok) {
      notify(participantSyncResult.message, true);
      await refreshVisibleData({ context: "Trial convert participant refresh", silent: true });
      return;
    }

    state.seasonBookings = [
      bookingInsertResult.data,
      ...state.seasonBookings.filter((entry) => entry.id !== bookingInsertResult.data.id),
    ].sort((left, right) => String(right.created_at || "").localeCompare(String(left.created_at || "")));

    convertedParticipantId = state.participants.find((entry) => entry.season_booking_id === bookingInsertResult.data.id)?.id || null;
  } else {
    const { data, error } = await state.supabase
      .from("participants")
      .insert({
        course_id: trial.course_id,
        season_id: session?.season_id || null,
        full_name: trial.full_name,
        phone: trial.phone || "",
      })
      .select("id, course_id, full_name, phone, created_at, season_id, season_booking_id")
      .single();

    if (error) {
      notify(getFriendlySupabaseMessage(error, "Probetraining konnte nicht als Teilnehmer angelegt werden."), true);
      return;
    }

    state.participants = [
      data,
      ...state.participants.filter((entry) => entry.id !== data.id),
    ].sort((left, right) => String(left.full_name || "").localeCompare(String(right.full_name || "")));
    convertedParticipantId = data.id;
  }

  const updateResult = await state.supabase
    .from("trial_requests")
    .update({
      status: "konvertiert",
      converted_participant_id: convertedParticipantId,
    })
    .eq("id", trial.id);

  if (updateResult.error) {
    notify(getFriendlySupabaseMessage(updateResult.error, "Probetraining konnte nicht als konvertiert markiert werden."), true);
    return;
  }

  await fetchSupportData();
  render();
  notify("Probetraining wurde als regulaerer Teilnehmer uebernommen.");
}

function handleJumpToToday() {
  const firstSession = getTodayScheduleSessions()[0];
  if (firstSession) {
    openTodaySession(firstSession.id);
    return;
  }
  scrollToSection("#courseListPanel");
}

function openTodaySession(sessionId, { onlyOpen = false } = {}) {
  const selectedSession = state.sessions.find((entry) => entry.id === sessionId);
  if (!selectedSession || !state.courses.some((course) => course.id === selectedSession.course_id)) return;
  state.selectedCourseId = selectedSession.course_id;
  state.attendanceFocusedSessionId = selectedSession.id;
  state.attendanceSeasonId = selectedSession.season_id || "";
  state.attendanceStandaloneFocus = null;
  state.participantSearch = "";
  state.attendanceFilter = onlyOpen ? "open" : "all";
  participantSearch.value = "";
  attendanceDate.value = selectedSession.session_date;
  scrollToSection("#attendancePanel");
}

function handleFocusNextCourse() {
  const todaySession = getTodaySessionTarget();
  const nextCourse = todaySession
    ? state.courses.find((course) => course.id === todaySession.course_id) || null
    : getNextCourseForToday();
  if (!nextCourse && !todaySession) {
    notify("Heute ist kein weiterer Kurs mit Terminplanung vorhanden.");
    return;
  }

  state.selectedCourseId = todaySession?.course_id || nextCourse.id;
  state.attendanceSeasonId = todaySession?.season_id || getDefaultSeasonId();
  state.attendanceStandaloneFocus = null;
  attendanceDate.value = getToday();
  syncAttendanceDateWithSeasonSessions();
  render();
  scrollToSection("#attendancePanel");
}

function renderCourseList() {
  courseList.innerHTML = "";

  const regularCourses = state.courses.filter(course => !course.special_date);

  if (!regularCourses.length) {
    courseList.appendChild(emptyStateTemplate.content.cloneNode(true));
    return;
  }

  regularCourses.forEach((course) => {
    const trainer = getCourseTrainerName(course);
    const snapshot = getCourseStatusSnapshot(course);
    const nextSessionLabel = snapshot.session
      ? `${formatDateLabel(snapshot.session.session_date)}${course.time ? ` | ${course.time} Uhr` : ""}`
      : "Noch kein genauer Termin";
    const card = document.createElement("article");
    card.className = `course-card${course.id === state.selectedCourseId ? " active" : ""}`;
    card.tabIndex = 0;
    card.innerHTML = `
        <div class="course-card-body">
          <h3>${escapeHtml(course.name)}</h3>
          <p class="course-meta">${escapeHtml(course.weekday)}${course.time ? ` - ${escapeHtml(course.time)} Uhr` : ""}</p>
          <p class="course-meta">${course.location ? escapeHtml(course.location) : "Ort noch nicht eingetragen"}</p>
          <p class="course-meta">Trainer: ${escapeHtml(trainer)}</p>
          <p class="course-meta">${escapeHtml(nextSessionLabel)}</p>
          <div class="course-status-grid">
            <span class="course-status-pill">${snapshot.participants.length} Teiln.</span>
            <span class="course-status-pill">${snapshot.presentCount} anwesend</span>
            <span class="course-status-pill">${snapshot.openCount} offen</span>
            ${snapshot.trialCount ? `<span class="course-status-pill course-status-pill-info">${snapshot.trialCount} Probe</span>` : ""}
            ${snapshot.dropInCount ? `<span class="course-status-pill course-status-pill-info">${snapshot.dropInCount} Einzelbuchungen</span>` : ""}
            ${snapshot.overrideCount ? `<span class="course-status-pill course-status-pill-warn">${snapshot.overrideCount} Umb.</span>` : ""}
          </div>
        </div>
      `;

    const openCourse = () => {
      startCourseEdit(course.id);
      render();
      scrollToSection("#attendancePanel");
    };

    card.addEventListener("click", openCourse);
    card.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        openCourse();
      }
    });

    const selectBtn = document.createElement("button");
    selectBtn.type = "button";
    selectBtn.className = "ghost";
    selectBtn.textContent = "Kurs öffnen";
    selectBtn.addEventListener("click", (event) => {
      event.stopPropagation();
      openCourse();
    });

    const actions = document.createElement("div");
    actions.className = "stat-card-actions";
    actions.appendChild(selectBtn);

    if (isAdmin()) {
      const editBtn = document.createElement("button");
      editBtn.type = "button";
      editBtn.className = "ghost";
      editBtn.textContent = "Bearbeiten";
      editBtn.addEventListener("click", (event) => {
        event.stopPropagation();
        startCourseEdit(course.id);
        setActiveSection("#coursePanel");
      });
      actions.appendChild(editBtn);
    }

    if (isAdmin()) {
      const deleteBtn = document.createElement("button");
      deleteBtn.type = "button";
      deleteBtn.className = "danger";
      deleteBtn.textContent = "Kurs löschen";
      deleteBtn.addEventListener("click", async (event) => {
        event.stopPropagation();
        state.selectedCourseId = course.id;
        await handleCourseDelete();
      });
      actions.appendChild(deleteBtn);
    }

    card.appendChild(actions);
    courseList.appendChild(card);
  });
}

function renderEvents() {
  if (!eventList) return;
  eventList.innerHTML = renderEventOverview(state.courses, getCourseStatusSnapshot, formatDateLabel);
  eventList.querySelectorAll('[data-event-course]').forEach(button => button.addEventListener('click', () => {
    startCourseEdit(button.dataset.eventCourse);
    render();
    scrollToSection('#attendancePanel');
  }));
}

function renderParticipants() {
  const course = getSelectedCourse();
  const season = getSelectedSeason();
  participantTableBody.innerHTML = "";
  participantCards.innerHTML = "";

  if (!course) {
    participantSectionTitle.textContent = "Bitte zuerst einen Kurs auswählen";
    courseActions.classList.add("hidden");
    return;
  }

  participantSectionTitle.textContent = season
    ? `${course.name} | ${season.name}`
    : `${course.name} verwalten`;
  courseActions.classList.remove("hidden");
  participantForm.classList.toggle("hidden", !canEditCourse(course) || !isAdmin());
  participantFormNotice?.classList.toggle("hidden", true);
  markAllPresentBtn.disabled = !canEditCourse(course);
  markAllAbsentBtn.disabled = !canEditCourse(course);
  const focusedStandaloneSession = getAttendanceStandaloneFocusSession(course.id);
  const sessionDate = focusedStandaloneSession?.session_date || getEffectiveAttendanceDate();
  const session = focusedStandaloneSession || getSessionForCourseAndDate(course.id, sessionDate);
  renderSessionExclusions(session, course);
  const records = getRecordsForSession(session?.id);
  const rawSessionParticipants = getFilteredParticipants(course.id, session?.id);
  const totalParticipants = getAttendanceParticipantsForCourse(course.id, session?.id).length;
  document.querySelector("#attendanceFilterResult").textContent = `${rawSessionParticipants.length} von ${totalParticipants} Personen angezeigt`;
  ["All", "Open"].forEach((suffix) => {
    const button = document.querySelector(`#attendanceFilter${suffix}`);
    const active = (state.attendanceFilter || "all") === suffix.toLowerCase();
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-pressed", String(active));
  });
  const sessionParticipants = [...rawSessionParticipants].sort((left, right) => {
      const leftRecord = records.find((entry) => entry.participant_id === left.id);
      const rightRecord = records.find((entry) => entry.participant_id === right.id);
      const leftPresent = left.is_trial
        ? left.trial_status === "teilgenommen"
        : left.is_dropin
          ? left.drop_in_status === "teilgenommen"
          : Boolean(leftRecord?.present);
      const leftAbsent = left.is_dropin ? left.drop_in_status === "abwesend" : !left.is_trial && Boolean(leftRecord) && !leftRecord?.present;
      const rightPresent = right.is_trial
        ? right.trial_status === "teilgenommen"
        : right.is_dropin
          ? right.drop_in_status === "teilgenommen"
          : Boolean(rightRecord?.present);
      const rightAbsent = right.is_dropin ? right.drop_in_status === "abwesend" : !right.is_trial && Boolean(rightRecord) && !rightRecord?.present;
      const leftBeatOut = getBeatOutEntryForParticipantSession(left.id, session?.id);
      const rightBeatOut = getBeatOutEntryForParticipantSession(right.id, session?.id);
      const getStatusRank = ({ present, absent, beatOut }) => {
        if (beatOut) return 2;
        if (present) return 0;
        if (absent) return 3;
        return 1;
      };
      const leftRank = getStatusRank({ present: leftPresent, absent: leftAbsent, beatOut: Boolean(leftBeatOut) });
      const rightRank = getStatusRank({ present: rightPresent, absent: rightAbsent, beatOut: Boolean(rightBeatOut) });

      if (leftRank !== rightRank) return leftRank - rightRank;

      return String(left.full_name || "").localeCompare(String(right.full_name || ""));
    });

  if (!sessionParticipants.length) {
    const row = document.createElement("tr");
      row.innerHTML = `<td colspan="5"><div class="empty-state"><p>Keine Teilnehmer für die aktuelle Suche gefunden.</p></div></td>`;
    participantTableBody.appendChild(row);
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.innerHTML = state.participantSearch
      ? '<h3>Keine passende Person gefunden.</h3><p>Prüfe den Namen oder setze die Suche zurück.</p>'
      : state.attendanceFilter === "open"
        ? '<h3>Keine offenen Check-ins.</h3><p>Unter „Alle“ kannst du die erfassten Personen ansehen und korrigieren.</p>'
        : '<h3>Noch keine Teilnehmer für diesen Termin.</h3><p>Prüfe den ausgewählten Kurs und Termin.</p>';
    participantCards.appendChild(empty);
    return;
  }

  let lastTableStatusGroup = null;
  let lastCardStatusGroup = null;
  const statusGroupLabels = {
    present: "Anwesend",
    open: "Noch offen",
    beatout: "BEAT-OUT",
    absent: "Abwesend",
  };

  sessionParticipants.forEach((participant) => {
    const isTrialParticipant = Boolean(participant.is_trial);
    const isDropInParticipant = Boolean(participant.is_dropin);
    const record = records.find((entry) => entry.participant_id === participant.id);
    const attendanceState = isTrialParticipant
      ? participant.trial_status === "teilgenommen" ? "present" : "open"
      : isDropInParticipant
        ? participant.drop_in_status === "teilgenommen" ? "present" : participant.drop_in_status === "abwesend" ? "absent" : "open"
        : getAttendanceStateFromRecord(record);
    const isPresent = attendanceState === "present";
    const isAbsent = attendanceState === "absent";
    const booking = getParticipantSeasonBooking(participant);
    const beatOutEntry = getBeatOutEntryForParticipantSession(participant.id, session?.id);
    const bookingUsage = getBeatOutUsageForBooking(booking?.id);
    const statusGroup = beatOutEntry
      ? "beatout"
      : isPresent
        ? "present"
        : isAbsent
          ? "absent"
          : "open";
    const attendanceSummary = !isTrialParticipant && !isDropInParticipant
      ? (booking
        ? getSeasonBookingAttendanceSummary(booking, participant)
        : getParticipantAttendanceSummary(participant, state.attendanceSeasonId))
      : null;
    const rateBadge = isTrialParticipant
      ? "Probe"
      : isDropInParticipant
        ? getSingleBookingLabel(participant)
        : `${attendanceSummary.present} von ${attendanceSummary.total}`;
    const rateMeta = !isTrialParticipant && !isDropInParticipant
      ? `${attendanceSummary.rate}%`
      : "";
    const targetOverride = session?.id ? getSessionOverrideForTarget(participant.id, session.id) : null;
    const overrideMeta = targetOverride ? getSessionOverrideLabel(targetOverride) : "";
      const overrideBadge = targetOverride
        ? `<div class="participant-override"><span class="status-pill status-pill-info">Ersatztermin</span><span class="participant-override-text">${escapeHtml(overrideMeta)}</span></div>`
        : "";
      const trialBadge = isTrialParticipant ? '<div class="participant-override"><span class="status-pill status-pill-info">Probetraining</span></div>' : "";
      const dropInBadge = isDropInParticipant ? `<div class="participant-override"><span class="status-pill status-pill-warn">${escapeHtml(getSingleBookingLabel(participant))}</span></div>` : "";
      const isCompletedForChecklist = !isTrialParticipant && (isPresent || isAbsent || Boolean(beatOutEntry));

      const row = document.createElement("tr");
      row.className = [
        `participant-row-${statusGroup}`,
        targetOverride ? "participant-row-override" : "",
        isTrialParticipant ? "participant-row-trial" : "",
        isDropInParticipant ? "participant-row-dropin" : "",
        isAbsent && !beatOutEntry ? "participant-row-absent" : "",
        !isAdmin() && isCompletedForChecklist ? "participant-row-complete" : "",
      ].filter(Boolean).join(" ");
    row.innerHTML = `
      <td>${isTrialParticipant || isDropInParticipant ? escapeHtml(participant.full_name) : `<button type="button" class="link-button participant-profile-btn">${escapeHtml(participant.full_name)}</button>`}</td>
      <td>
        <div class="participant-meta-stack">
          <div>${participant.phone ? escapeHtml(participant.phone) : '<span class="muted">-</span>'}</div>
          ${booking ? `<div class="stat-meta beatout-meta">BEAT-OUT ${bookingUsage.used}/${bookingUsage.limit}</div>` : ""}
          ${trialBadge}
          ${dropInBadge}
          ${overrideBadge}
        </div>
      </td>
      <td>
        <div class="attendance-state-control">
          <button type="button" class="attendance-state-btn${isPresent ? " is-active is-present" : ""}" data-state="present" aria-pressed="${isPresent}" aria-label="${escapeHtml(participant.full_name)}: anwesend">Anwesend</button>
          <button type="button" class="attendance-state-btn${isAbsent ? " is-active is-absent" : ""}" data-state="absent" aria-pressed="${isAbsent}" aria-label="${escapeHtml(participant.full_name)}: abwesend">Abwesend</button>
        </div>
      </td>
      <td>
        <div class="participant-rate-cell">
          <span class="badge">${rateBadge}</span>
          ${rateMeta ? `<span class="stat-meta">${escapeHtml(rateMeta)}</span>` : ""}
        </div>
      </td>
      <td>
        <div class="mini-actions table-actions">
          <button type="button" class="ghost participant-beatout-btn${beatOutEntry ? " is-active" : ""}">${beatOutEntry ? "BEAT-OUT aktiv" : "BEAT-OUT"}</button>
          <button type="button" class="ghost participant-move-btn">${targetOverride ? "Terminwechsel aufheben" : booking ? "Termin umbuchen" : "Umbuchen"}</button>
          <button type="button" class="danger participant-delete-btn">${booking ? "Aus Kurstag" : "Löschen"}</button>
        </div>
      </td>
    `;

    const attendanceButtons = Array.from(row.querySelectorAll(".attendance-state-btn"));
    attendanceButtons.forEach((button) => {
      button.disabled = !canEditCourse(course);
    });
    if (!isTrialParticipant && !isDropInParticipant) {
      attendanceButtons.forEach((button) => {
        button.addEventListener("click", async () => {
          await setAttendanceState(course.id, participant.id, button.dataset.state);
        });
      });
    } else if (isTrialParticipant) {
      const presentButton = attendanceButtons.find((button) => button.dataset.state === "present");
      const absentButton = attendanceButtons.find((button) => button.dataset.state === "absent");
      if (absentButton) {
        absentButton.disabled = true;
      }
      presentButton?.addEventListener("click", async () => {
        await updateTrialStatus(
          participant.trial_request_id,
          participant.trial_status === "teilgenommen" ? "gebucht" : "teilgenommen",
        );
      });
    } else if (isDropInParticipant) {
      const presentButton = attendanceButtons.find((button) => button.dataset.state === "present");
      const absentButton = attendanceButtons.find((button) => button.dataset.state === "absent");
      if (absentButton) {
        absentButton.addEventListener("click", async () => {
          await updateDropInStatus(participant.drop_in_booking_id, "abwesend");
        });
      }
      presentButton?.addEventListener("click", async () => {
        await updateDropInStatus(
          participant.drop_in_booking_id,
          participant.drop_in_status === "teilgenommen" ? "gebucht" : "teilgenommen",
        );
      });
    }

    const moveButton = row.querySelector(".participant-move-btn");
    moveButton.disabled = !canEditCourse(course);
    if (!isTrialParticipant && !isDropInParticipant) {
      moveButton.addEventListener("click", async () => {
        await handleParticipantMove(participant, course);
      });
    } else if (isTrialParticipant) {
      moveButton.addEventListener("click", async () => {
        const trial = state.trialRequests.find((entry) => entry.id === participant.trial_request_id) || null;
        await openTrialMoveModal(trial);
      });
    } else if (isDropInParticipant) {
      moveButton.addEventListener("click", async () => {
        const dropIn = state.dropInBookings.find((entry) => entry.id === participant.drop_in_booking_id) || null;
        await openDropInMoveModal(dropIn);
      });
    }

    const beatOutButton = row.querySelector(".participant-beatout-btn");
    beatOutButton.disabled = !canEditCourse(course) || !booking || isTrialParticipant || isDropInParticipant;
    if (!isTrialParticipant && !isDropInParticipant) {
      beatOutButton.addEventListener("click", async () => {
        await toggleBeatOut(course.id, participant.id);
      });
    }

    const deleteButton = row.querySelector(".participant-delete-btn");
    deleteButton.disabled = !canEditCourse(course) || isTrialParticipant;
    if (!isTrialParticipant && !isDropInParticipant) {
      deleteButton.addEventListener("click", async () => {
        await handleParticipantDelete(participant, course);
      });
      row.querySelector(".participant-profile-btn").addEventListener("click", () => {
        openParticipantProfile(participant.id, booking?.id || participant.season_booking_id);
      });
    } else if (isDropInParticipant) {
      deleteButton.addEventListener("click", async () => {
        const dropIn = state.dropInBookings.find((entry) => entry.id === participant.drop_in_booking_id) || null;
        await handleDropInDelete(dropIn);
      });
    }

    if (isDropInParticipant) {
      moveButton.textContent = `${getSingleBookingLabel(participant)} umbuchen`;
      deleteButton.textContent = "Stornieren";
    } else if (isTrialParticipant) {
      moveButton.textContent = "Probetraining umbuchen";
    }

    if (statusGroup !== lastTableStatusGroup) {
      const separator = document.createElement("tr");
      separator.className = `participant-status-separator participant-status-separator-${statusGroup}`;
      separator.innerHTML = `<td colspan="5"><span>${escapeHtml(statusGroupLabels[statusGroup])}</span></td>`;
      participantTableBody.appendChild(separator);
      lastTableStatusGroup = statusGroup;
    }
    trainingManagement.decorate(row.querySelector('td'),booking?.id);
    participantTableBody.appendChild(row);

    const mobileStatusLabel = isDropInParticipant
      ? `${getSingleBookingLabel(participant)} ${isPresent ? "teilgenommen" : "gebucht"}`
      : isTrialParticipant
        ? isPresent ? "Probetraining teilgenommen" : "Probetraining gebucht"
        : isPresent
          ? "Anwesend"
          : beatOutEntry
            ? "BEAT-OUT aktiv"
          : isAbsent
            ? "Abwesend"
            : "Noch offen";
      const card = document.createElement("article");
      card.className = `participant-card participant-card-${statusGroup}${targetOverride ? " participant-card-override" : ""}${isTrialParticipant ? " participant-card-trial" : ""}${isDropInParticipant ? " participant-card-dropin" : ""}${!isAdmin() && isCompletedForChecklist ? " participant-card-complete" : ""}`;
      card.innerHTML = `
        <div class="participant-card-head">
          <div>
            <h3>${isTrialParticipant || isDropInParticipant ? escapeHtml(participant.full_name) : `<button type="button" class="link-button participant-profile-btn">${escapeHtml(participant.full_name)}</button>`}</h3>
            <p class="stat-meta">${participant.phone ? escapeHtml(participant.phone) : "Keine Telefonnummer"}</p>
          ${booking ? `<p class="stat-meta beatout-meta">BEAT-OUT ${bookingUsage.used}/${bookingUsage.limit}</p>` : ""}
          ${trialBadge}
          ${dropInBadge}
          ${overrideBadge}
        </div>
        <div class="participant-rate-stack">
          <span class="badge">${rateBadge}</span>
          ${rateMeta ? `<span class="stat-meta">${escapeHtml(rateMeta)}</span>` : ""}
        </div>
      </div>
        <div class="participant-card-status-row">
          <div class="participant-card-status-copy">
            <span class="participant-card-section-label">Anwesenheit</span>
            <strong>${escapeHtml(mobileStatusLabel)}</strong>
            <span class="participant-card-status-hint">${isTrialParticipant ? "Tippen für Teilnahme" : isDropInParticipant ? "Tippen für Teilnahme" : "Status direkt setzen"}</span>
          </div>
          <div class="attendance-state-control">
            <button type="button" class="attendance-state-btn${isPresent ? " is-active is-present" : ""}" data-state="present" aria-pressed="${isPresent}" aria-label="${escapeHtml(participant.full_name)}: anwesend">Anwesend</button>
            <button type="button" class="attendance-state-btn${isAbsent ? " is-active is-absent" : ""}" data-state="absent" aria-pressed="${isAbsent}" aria-label="${escapeHtml(participant.full_name)}: abwesend">Abwesend</button>
          </div>
        </div>
      <details class="participant-more-actions">
        <summary>Weitere Aktionen</summary>
        <div class="participant-card-actions participant-card-actions-secondary">
        <button type="button" class="ghost participant-beatout-btn${beatOutEntry ? " is-active" : ""}">${beatOutEntry ? "BEAT-OUT aktiv" : "BEAT-OUT"}</button>
        <button type="button" class="ghost participant-move-btn">${targetOverride ? "Terminwechsel aufheben" : booking ? "Termin umbuchen" : "Umbuchen"}</button>
        <button type="button" class="danger participant-delete-btn">${booking ? "Aus Kurstag" : "Löschen"}</button>
      </div>
      </details>
    `;

      const mobileStatusRow = card.querySelector(".participant-card-status-row");
      const mobileAttendanceButtons = Array.from(card.querySelectorAll(".attendance-state-btn"));
      mobileAttendanceButtons.forEach((button) => {
        button.disabled = !canEditCourse(course);
      });
      if (!isTrialParticipant && !isDropInParticipant) {
        mobileAttendanceButtons.forEach((button) => {
          button.addEventListener("click", async (event) => {
            event.stopPropagation();
            await setAttendanceState(course.id, participant.id, button.dataset.state);
          });
        });
      } else if (isTrialParticipant) {
        const presentButton = mobileAttendanceButtons.find((button) => button.dataset.state === "present");
        const absentButton = mobileAttendanceButtons.find((button) => button.dataset.state === "absent");
        if (absentButton) {
          absentButton.disabled = true;
        }
        mobileStatusRow.classList.add("participant-card-status-row-clickable");
        mobileStatusRow.addEventListener("click", async () => {
          if (!canEditCourse(course)) return;
          await updateTrialStatus(
            participant.trial_request_id,
            participant.trial_status === "teilgenommen" ? "gebucht" : "teilgenommen",
          );
        });
        presentButton?.addEventListener("click", async (event) => {
          event.stopPropagation();
          await updateTrialStatus(
            participant.trial_request_id,
            participant.trial_status === "teilgenommen" ? "gebucht" : "teilgenommen",
          );
        });
      } else if (isDropInParticipant) {
        const presentButton = mobileAttendanceButtons.find((button) => button.dataset.state === "present");
        const absentButton = mobileAttendanceButtons.find((button) => button.dataset.state === "absent");
        if (absentButton) {
          absentButton.addEventListener("click", async (event) => {
            event.stopPropagation();
            await updateDropInStatus(participant.drop_in_booking_id, "abwesend");
          });
        }
        mobileStatusRow.classList.add("participant-card-status-row-clickable");
        mobileStatusRow.addEventListener("click", async () => {
          if (!canEditCourse(course)) return;
          await updateDropInStatus(
            participant.drop_in_booking_id,
            participant.drop_in_status === "teilgenommen" ? "gebucht" : "teilgenommen",
          );
        });
        presentButton?.addEventListener("click", async (event) => {
          event.stopPropagation();
          await updateDropInStatus(
            participant.drop_in_booking_id,
            participant.drop_in_status === "teilgenommen" ? "gebucht" : "teilgenommen",
          );
        });
      }

      const mobileMoveButton = card.querySelector(".participant-move-btn");
      mobileMoveButton.disabled = !canEditCourse(course);
      if (!isTrialParticipant && !isDropInParticipant) {
        mobileMoveButton.addEventListener("click", async () => {
          await handleParticipantMove(participant, course);
        });
      } else if (isTrialParticipant) {
        mobileMoveButton.addEventListener("click", async () => {
          const trial = state.trialRequests.find((entry) => entry.id === participant.trial_request_id) || null;
          await openTrialMoveModal(trial);
        });
      } else if (isDropInParticipant) {
        mobileMoveButton.addEventListener("click", async () => {
          const dropIn = state.dropInBookings.find((entry) => entry.id === participant.drop_in_booking_id) || null;
          await openDropInMoveModal(dropIn);
        });
      }

    const mobileBeatOutButton = card.querySelector(".participant-beatout-btn");
    mobileBeatOutButton.disabled = !canEditCourse(course) || !booking || isTrialParticipant || isDropInParticipant;
    if (!isTrialParticipant && !isDropInParticipant) {
      mobileBeatOutButton.addEventListener("click", async () => {
        await toggleBeatOut(course.id, participant.id);
      });
    }

    const mobileDeleteButton = card.querySelector(".participant-delete-btn");
    mobileDeleteButton.disabled = !canEditCourse(course) || isTrialParticipant;
    if (!isTrialParticipant && !isDropInParticipant) {
      mobileDeleteButton.addEventListener("click", async () => {
        await handleParticipantDelete(participant, course);
      });
      card.querySelector(".participant-profile-btn").addEventListener("click", () => {
        openParticipantProfile(participant.id, booking?.id || participant.season_booking_id);
      });
    } else if (isDropInParticipant) {
      mobileDeleteButton.addEventListener("click", async () => {
        const dropIn = state.dropInBookings.find((entry) => entry.id === participant.drop_in_booking_id) || null;
        await handleDropInDelete(dropIn);
      });
    }

    if (isDropInParticipant) {
      mobileMoveButton.textContent = `${getSingleBookingLabel(participant)} umbuchen`;
      mobileDeleteButton.textContent = "Stornieren";
    } else if (isTrialParticipant) {
      mobileMoveButton.textContent = "Probetraining umbuchen";
    }

    if (statusGroup !== lastCardStatusGroup) {
      const separator = document.createElement("div");
      separator.className = `participant-card-status-separator participant-card-status-separator-${statusGroup}`;
      separator.textContent = statusGroupLabels[statusGroup];
      participantCards.appendChild(separator);
      lastCardStatusGroup = statusGroup;
    }
    trainingManagement.decorate(card.querySelector('h3')?.parentElement,booking?.id);
    participantCards.appendChild(card);
  });
}

function renderSessionExclusions(session, course) {
  if (!sessionExclusionsCard || !sessionExclusionsList) {
    return;
  }

  const exclusions = session?.id
    ? state.sessionExclusions.filter((entry) => entry.session_id === session.id)
    : [];

  if (!session?.id || !exclusions.length) {
    sessionExclusionsCard.classList.add("hidden");
    sessionExclusionsList.innerHTML = "";
    return;
  }

  sessionExclusionsCard.classList.remove("hidden");
  sessionExclusionsList.innerHTML = "";
  exclusions.forEach((exclusion) => {
    const participant = state.participants.find((entry) => entry.id === exclusion.participant_id) || null;
    const booking = participant ? getParticipantSeasonBooking(participant) : null;
    const item = document.createElement("div");
    item.className = "session-exclusion-item";
    item.innerHTML = `
      <div>
        <strong>${escapeHtml(participant?.full_name || "Teilnehmer")}</strong>
        <p class="stat-meta">${escapeHtml(course?.name || "Kurs")} • nur für ${escapeHtml(formatDateLabel(session.session_date))} ausgesetzt</p>
        ${booking ? `<p class="stat-meta">Buchung bleibt aktiv: ${escapeHtml(booking.package_type)} • ${escapeHtml(formatSelectedDays(booking.selected_days))}</p>` : ""}
      </div>
      <button type="button" class="ghost">Wiederherstellen</button>
    `;
    item.querySelector("button")?.addEventListener("click", async () => {
      await restoreParticipantSessionExclusion(exclusion);
    });
    sessionExclusionsList.appendChild(item);
  });
}

function openParticipantProfile(participantId, bookingId = null) {
  state.selectedParticipantId = participantId || null;
  renderParticipantProfile(bookingId);
}

function closeParticipantProfileModal() {
  state.selectedParticipantId = null;
  participantProfileModal?.classList.add("hidden");
}

function renderParticipantProfile(fallbackBookingId = null) {
  if (!participantProfileModal || !participantProfileBody || !participantProfileTitle) {
    return;
  }

  if (!state.selectedParticipantId && !fallbackBookingId) {
    participantProfileModal.classList.add("hidden");
    return;
  }

  const participant = state.participants.find((entry) => entry.id === state.selectedParticipantId) || null;
  const booking = state.seasonBookings.find((entry) => entry.id === (participant?.season_booking_id || fallbackBookingId)) || null;

  if (!participant && !booking) {
    participantProfileModal.classList.add("hidden");
    return;
  }

  const title = participant?.full_name || booking?.full_name || "Teilnehmerprofil";
  const course = participant ? state.courses.find((entry) => entry.id === participant.course_id) || null : null;
  const season = state.seasons.find((entry) => entry.id === (participant?.season_id || booking?.season_id)) || null;
  const packageType = booking?.package_type || "Keine Buchung";
  const days = booking ? formatSelectedDays(booking.selected_days) : "Nicht hinterlegt";
  const rate = participant ? getParticipantSeasonAttendanceRate(participant, season?.id) : 0;
  const beatOutUsage = booking ? getBeatOutUsageForBooking(booking.id) : { used: 0, limit: 0, remaining: 0 };
  const rewardStatus = getFreeSeasonRewardStatus(booking || participant || {});
  const levelUpStatus = getLevelUpStatus(booking || participant || {});
  const contactMeta = getContactStatusMeta(booking?.contact_status);
  const history = participant ? getParticipantRecentHistory(participant.id, 6) : [];
  const phoneLabel = participant?.phone ? escapeHtml(participant.phone) : booking?.phone ? escapeHtml(booking.phone) : "Keine Telefonnummer";
  const rewardMeta = rewardStatus.redeemedRewards
    ? `${rewardStatus.redeemedRewards} eingelöst`
    : "Noch nichts eingelöst";

  participantProfileTitle.textContent = title;
  participantProfileBody.innerHTML = `
    <div class="participant-profile-sheet">
      <section class="profile-sheet-card profile-sheet-card-wide">
        <div class="profile-sheet-head">
          <div>
            <p class="eyebrow">Stammdaten</p>
            <h3>${escapeHtml(title)}</h3>
          </div>
          <span class="course-status-pill ${contactMeta.variant === "ok" ? "" : contactMeta.variant === "warn" ? "course-status-pill-warn" : "course-status-pill-info"}">${escapeHtml(contactMeta.label)}</span>
        </div>
        <div class="profile-sheet-grid">
          <p><strong>Aktueller Kurs</strong><span>${escapeHtml(course?.name || "Noch keinem Kurs zugeordnet")}</span></p>
          <p><strong>Wochentag</strong><span>${escapeHtml(course?.weekday || "Ohne festen Wochentag")}</span></p>
          <p><strong>Season</strong><span>${escapeHtml(season?.name || "Keine aktive Season")}</span></p>
          <p><strong>Paket</strong><span>${escapeHtml(packageType)}</span></p>
          <p><strong>Trainingstage</strong><span>${escapeHtml(days)}</span></p>
          <p><strong>Kontakt</strong><span>${phoneLabel}</span></p>
        </div>
      </section>
      <section class="profile-sheet-card">
        <p class="eyebrow">Teilnahme</p>
        <h3>Anwesenheitsquote</h3>
        <p class="hero-stat">${participant ? `${rate}%` : "-"}</p>
        <p class="stat-meta">Aktive Season | auf Basis der aktuellen Buchung</p>
      </section>
      <section class="profile-sheet-card">
        <p class="eyebrow">Kulanz</p>
        <h3>BEAT-OUTS</h3>
        <p class="hero-stat">${booking ? `${beatOutUsage.used}/${beatOutUsage.limit}` : "-"}</p>
        <p class="stat-meta">${booking ? `${beatOutUsage.remaining} verbleibend in dieser Season` : "Nur bei Season-Buchung verfügbar"}</p>
      </section>
      <section class="profile-sheet-card">
        <p class="eyebrow">Reward</p>
        <h3>Gratis-Season</h3>
        <p class="hero-stat">${rewardStatus.availableRewards}</p>
        <p class="stat-meta">${rewardMeta} | Nächste Schwelle bei ${rewardStatus.nextMilestone} BEAT-OUTs (${escapeHtml(rewardStatus.packageType)})</p>
      </section>
      <section class="profile-sheet-card">
        <p class="eyebrow">Loyalität</p>
        <h3>Level-Up</h3>
        <p class="hero-stat">${levelUpStatus.totalPoints}</p>
        <p class="stat-meta">${levelUpStatus.reachedMilestone ? `Geschenk bei ${levelUpStatus.totalPoints} erreicht` : `Noch ${levelUpStatus.remainingToNext} bis ${levelUpStatus.nextMilestone}`}</p>
      </section>
      <section class="profile-sheet-card profile-history-card profile-sheet-card-wide">
        <div class="profile-sheet-head">
          <div>
            <p class="eyebrow">Historie</p>
            <h3>Letzte dokumentierte Termine</h3>
          </div>
          <p class="stat-meta">Die letzten 6 Einträge aus Anwesenheit, Abwesenheit und BEAT-OUTs.</p>
        </div>
        <div class="stack">
        ${history.length
          ? history.map((entry) => `
            <div class="list-row">
              <strong>${escapeHtml(formatDateLabel(entry.date))}</strong>
              <span class="stat-meta">${escapeHtml(entry.courseName)} | ${entry.present ? "anwesend" : entry.beatOut ? "BEAT-OUT" : "abwesend"}</span>
            </div>
          `).join("")
          : '<p class="stat-meta">Noch keine dokumentierte Historie vorhanden.</p>'}
        </div>
      </section>
    </div>
  `;

  participantProfileModal.classList.remove("hidden");
}

// Match the sticky course context to the actual mobile navigation height.
if (typeof ResizeObserver !== 'undefined' && appNav) {
  new ResizeObserver(() => {
    document.documentElement.style.setProperty('--attendance-nav-offset',`${Math.ceil(appNav.getBoundingClientRect().height) + 28}px`);
  }).observe(appNav);
}

function renderMobileSessionSummary() {
  const course = getSelectedCourse();
  mobileSessionSummary.innerHTML = "";
  const contextBar = document.querySelector('#attendanceContextBar');
  if (contextBar) { contextBar.innerHTML = ''; contextBar.classList.toggle('hidden',!course); }

  if (!course) {
    mobileSessionSummary.classList.add("hidden");
    return;
  }

  const sessionDate = getEffectiveAttendanceDate();
  const session = getSessionForCourseAndDate(course.id, sessionDate);
  const participants = getAttendanceParticipantsForCourse(course.id, session?.id);
  const { present: presentCount, absent: absentCount, beatout: beatOutCount, open: openCount } = getRosterCounts(participants, session?.id);

  if (contextBar) contextBar.innerHTML = `<div><strong>${escapeHtml(course.name)}</strong><span>${escapeHtml(formatDateLabel(sessionDate))}${course.time ? ` · ${escapeHtml(course.time.slice(0,5))} Uhr` : ''}</span></div><span class="attendance-context-open" aria-label="${openCount} offene Anwesenheiten">${openCount} offen</span>`;

  mobileSessionSummary.classList.remove("hidden");
  mobileSessionSummary.innerHTML = `
      <h3>${escapeHtml(course.name)}</h3>
      <p class="hero-stat">${presentCount} von ${participants.length} anwesend</p>
      <p class="stat-meta">${escapeHtml(course.weekday)}${course.time ? ` | ${escapeHtml(course.time)} Uhr` : ""}</p>
      <p class="stat-meta">${escapeHtml(formatDateLabel(sessionDate))} · ${state.isOffline ? "Offline · Änderungen werden zur Synchronisierung vorgemerkt" : "Änderungen werden automatisch gespeichert"}</p>
      <progress class="attendance-progress" max="${Math.max(participants.length, 1)}" value="${participants.length - openCount}" aria-label="Erfasste Anwesenheitsstatus"></progress>
      ${!isAdmin() ? '<p class="stat-meta">Checklistenmodus: offene Personen stehen oben.</p>' : ""}
      <div class="mobile-session-summary-grid">
        <div><strong>${presentCount}</strong><span>Anwesend</span></div>
        <div><strong>${absentCount}</strong><span>Abwesend</span></div>
        <div><strong>${beatOutCount}</strong><span>BEAT-OUT</span></div>
        <div><strong>${openCount}</strong><span>Offen</span></div>
      </div>
      <p class="attendance-correction-hint">Korrektur: aktiven Status erneut antippen, um ihn auf „Offen“ zurückzusetzen.</p>
  `;
}

function renderStats() {
  statsCards.innerHTML = "";

  if (!state.courses.length) {
    statsCards.appendChild(emptyStateTemplate.content.cloneNode(true));
    return;
  }

  state.courses.forEach((course) => {
    const courseParticipants = getParticipantsForCourse(course.id);
    const courseSessions = getSessionsForCourse(course.id);
    const aggregate = getCourseAttendanceAggregate(course.id);
    const average = aggregate.rate ?? 0;

    const card = document.createElement("article");
    card.className = "stat-card";
    card.innerHTML = `
      <h3>${escapeHtml(course.name)}</h3>
      <p class="stat-meta">Gesamt | ${courseParticipants.length} Teilnehmer</p>
      <p class="stat-meta">Gesamt | ${courseSessions.length} dokumentierte Termine</p>
      <p class="stat-meta">Gesamt | Trainer: ${escapeHtml(getCourseTrainerName(course))}</p>
      <p class="hero-stat">${average}%</p>
      <p class="stat-meta">Gesamt | durchschnittliche Anwesenheit</p>
    `;
    statsCards.appendChild(card);
  });
}

function renderBusinessDashboard() {
  businessCards.innerHTML = "";
  businessInsights.innerHTML = "";

  if (!state.courses.length) {
    businessCards.appendChild(emptyStateTemplate.content.cloneNode(true));
    return;
  }

  const selectedMonth = getSelectedMonth();
  const monthSessions = getSessionsForMonth(selectedMonth);
  const monthRecordSessionIds = new Set(
    monthSessions.flatMap((session) => getGroupedSessionsForCourseDate(session).map((entry) => entry.id)),
  );
  const monthRecords = state.records.filter((record) => monthRecordSessionIds.has(record.session_id));
  const presentRecords = monthRecords.filter((record) => record.present).length;
  const absentRecords = monthRecords.filter((record) => !record.present).length;
  const totalMarked = presentRecords + absentRecords;
  const noShowRate = totalMarked ? Math.round((absentRecords / totalMarked) * 100) : 0;
  const monthAggregate = getMonthAttendanceAggregate(selectedMonth);
  const avgAttendance = monthAggregate.rate ?? 0;
  const activeTrainerIds = new Set(
    state.courses
      .map((course) => getCourseTrainerKey(course))
      .filter(Boolean),
  );
  const newParticipantsThisMonth = state.participants.filter((participant) => {
    return String(participant.created_at || "").startsWith(selectedMonth);
  }).length;
  const monthTrials = state.trialRequests.filter((trial) => {
    const session = trial.attendance_session_id
      ? state.sessions.find((entry) => entry.id === trial.attendance_session_id) || null
      : null;
    const referenceDate = session?.session_date || String(trial.created_at || "");
    return String(referenceDate).startsWith(selectedMonth);
  });
  const convertedTrials = monthTrials.filter((trial) => trial.status === "konvertiert").length;
  const trialConversionRate = monthTrials.length ? Math.round((convertedTrials / monthTrials.length) * 100) : 0;

  const summaryCards = [
    { title: "Teilnehmer gesamt", value: state.participants.length, meta: `Gesamt | ${newParticipantsThisMonth} neu im ${getSelectedMonthLabel()}` },
    { title: "Aktive Trainer", value: activeTrainerIds.size, meta: `Gesamt | ${state.courses.length} Kurse im System` },
    { title: "Termine im Monat", value: monthSessions.length, meta: `Monat | alle Termine im ${getSelectedMonthLabel()}` },
    { title: "Fehlquote", value: `${noShowRate}%`, meta: `Monat | dazu ${avgAttendance}% dokumentierte Anwesenheit` },
    { title: "Probetrainings", value: monthTrials.length, meta: `Monat | ${convertedTrials} davon konvertiert` },
    { title: "Conversion", value: `${trialConversionRate}%`, meta: "Monat | Anteil der konvertierten Probetrainings" },
  ];

  summaryCards.forEach((item) => {
    const card = document.createElement("article");
    card.className = "stat-card";
    card.innerHTML = `
      <h3>${escapeHtml(item.title)}</h3>
      <p class="hero-stat">${escapeHtml(item.value)}</p>
      <p class="stat-meta">${escapeHtml(item.meta)}</p>
    `;
    businessCards.appendChild(card);
  });

  const topCourse = getTopCourseByAttendance({ monthValue: selectedMonth });
  const topTrainer = getTopTrainerByAttendance({ monthValue: selectedMonth });
  const busiestWeekday = getBusiestWeekday({ monthValue: selectedMonth });
  const weakestCourse = getWeakestCourseByAttendance({ monthValue: selectedMonth });

  const insightCards = [
    {
      title: "Bester Kurs",
      value: topCourse ? `${topCourse.name} (${topCourse.rate}%)` : "Noch keine Daten",
      meta: `Monat | beste Anwesenheitsquote im ${getSelectedMonthLabel()}`,
    },
    {
      title: "Bester Trainer",
      value: topTrainer ? `${topTrainer.name} (${topTrainer.rate}%)` : "Noch keine Daten",
      meta: `Monat | beste Durchschnittsquote im ${getSelectedMonthLabel()}`,
    },
    {
      title: "Bester Wochentag",
      value: busiestWeekday ? busiestWeekday.label : "Noch keine Daten",
      meta: busiestWeekday ? `Monat | ${busiestWeekday.sessions} Termine im ${getSelectedMonthLabel()}` : "Monat | noch ohne belastbare Daten",
    },
    {
      title: "Auffälliger Kurs",
      value: weakestCourse ? `${weakestCourse.name} (${weakestCourse.rate}%)` : "Kein Ausreißer",
      meta: `Monat | niedrigste Anwesenheitsquote im ${getSelectedMonthLabel()}`,
    },
  ];

  insightCards.forEach((item) => {
    const card = document.createElement("article");
    card.className = "stat-card";
    card.innerHTML = `
      <h3>${escapeHtml(item.title)}</h3>
      <p class="hero-stat">${escapeHtml(item.value)}</p>
      <p class="stat-meta">${escapeHtml(item.meta)}</p>
    `;
    businessInsights.appendChild(card);
  });

  const trialSeasonCard = document.createElement("article");
  trialSeasonCard.className = "stat-card";
  trialSeasonCard.innerHTML = `
    <h3>Conversion pro Season</h3>
    <p class="stat-meta">Monat | Probetrainings nach Season und wie viele davon zu Buchungen wurden.</p>
  `;
  const trialSeasonList = document.createElement("div");
  trialSeasonList.className = "stack";
  const trialSeasonSummaries = getTrialSeasonSummaries(selectedMonth);
  if (trialSeasonSummaries.length) {
    trialSeasonSummaries.forEach((entry) => {
      const row = document.createElement("div");
      row.className = "list-row";
      row.innerHTML = `
        <div>
          <strong>${escapeHtml(entry.label)}</strong>
          <div class="stat-meta">${entry.total} Probetrainings | ${entry.converted} konvertiert</div>
        </div>
      `;
      const rowActions = document.createElement("div");
      rowActions.className = "mini-actions";
      const conversionPill = document.createElement("span");
      conversionPill.className = `status-pill ${entry.rate >= 50 ? "status-pill-info" : "status-pill-warn"}`;
      conversionPill.textContent = `${entry.rate}% Conversion`;
      rowActions.appendChild(conversionPill);
      row.appendChild(rowActions);
      trialSeasonList.appendChild(row);
    });
  } else {
    trialSeasonList.innerHTML = '<p class="stat-meta">Noch keine Probetrainings mit Season-Bezug im gewählten Monat.</p>';
  }
  trialSeasonCard.appendChild(trialSeasonList);
  businessInsights.appendChild(trialSeasonCard);
}

function getBeatOutAnalysisRows() {
  const grouped = new Map();

  state.beatOutEntries.forEach((entry) => {
    const booking = state.seasonBookings.find((bookingEntry) => bookingEntry.id === entry.season_booking_id) || null;
    const participant = state.participants.find((participantEntry) => participantEntry.id === entry.participant_id) || null;
    const source = booking || participant || {};
    const key = booking
      ? getPersonKey(booking)
      : participant
        ? getPersonKey(participant)
        : `entry:${entry.id}`;
    const session = state.sessions.find((sessionEntry) => sessionEntry.id === entry.session_id) || null;
    const season = state.seasons.find((seasonEntry) => seasonEntry.id === (session?.season_id || booking?.season_id)) || null;
    const course = state.courses.find((courseEntry) => courseEntry.id === session?.course_id) || null;

    if (!grouped.has(key)) {
      grouped.set(key, {
        key,
        source,
        fullName: source.full_name || "Unbekannt",
        phone: source.phone || "",
        entries: [],
      });
    }

    grouped.get(key).entries.push({
      id: entry.id,
      sessionId: entry.session_id,
      date: session?.session_date || "",
      createdAt: entry.created_at || "",
      courseName: course?.name || "Kurs",
      seasonName: season?.name || booking?.season_name || "Season",
    });
  });

  const activeSeason = getSelectedSeason() || state.seasons.find((season) => season.status === "aktiv") || null;

  return Array.from(grouped.values())
    .map((group) => {
      const personBookings = state.seasonBookings.filter((booking) => getPersonKey(booking) === group.key);
      const referenceBooking = (
        (activeSeason && personBookings.find((booking) => booking.season_id === activeSeason.id))
        || personBookings
          .slice()
          .sort((left, right) => {
            const leftSeason = state.seasons.find((season) => season.id === left.season_id) || null;
            const rightSeason = state.seasons.find((season) => season.id === right.season_id) || null;
            const leftAnchor = leftSeason?.end_date || leftSeason?.start_date || left.created_at || "";
            const rightAnchor = rightSeason?.end_date || rightSeason?.start_date || right.created_at || "";
            return String(rightAnchor).localeCompare(String(leftAnchor));
          })[0]
        || null
      );

      const seasonUsage = referenceBooking
        ? getBeatOutUsageForBooking(referenceBooking.id)
        : { used: 0, limit: 0, remaining: 0 };
      const rewardStatus = getFreeSeasonRewardStatus(referenceBooking || group.source);
      const uniqueEntries = Array.from(
        new Map(
          group.entries.map((entry) => [
            `${entry.sessionId || entry.id}`,
            entry,
          ]),
        ).values(),
      ).sort((left, right) => {
        const leftAnchor = left.date || left.createdAt || "";
        const rightAnchor = right.date || right.createdAt || "";
        return String(rightAnchor).localeCompare(String(leftAnchor));
      });

      return {
        ...group,
        referenceBooking,
        seasonUsage,
        rewardStatus,
        lifetimeTotal: getLifetimeBeatOutCount(referenceBooking || group.source),
        entries: uniqueEntries,
      };
    })
    .sort((left, right) => {
      if (right.lifetimeTotal !== left.lifetimeTotal) {
        return right.lifetimeTotal - left.lifetimeTotal;
      }
      const leftDate = left.entries[0]?.date || left.entries[0]?.createdAt || "";
      const rightDate = right.entries[0]?.date || right.entries[0]?.createdAt || "";
      if (leftDate !== rightDate) {
        return String(rightDate).localeCompare(String(leftDate));
      }
      return String(left.fullName || "").localeCompare(String(right.fullName || ""), "de");
    });
}

function renderBeatOutAnalysis() {
  if (!beatoutCards || !beatoutHistory) {
    return;
  }

  beatoutCards.innerHTML = "";
  beatoutHistory.innerHTML = "";

  const rows = getBeatOutAnalysisRows();
  const activeSeason = getSelectedSeason() || state.seasons.find((season) => season.status === "aktiv") || null;

  const activeSeasonBookings = activeSeason
    ? state.seasonBookings.filter((booking) => booking.season_id === activeSeason.id && getBeatOutLimitForPackage(booking.package_type) > 0)
    : [];
  const activeSeasonUsed = activeSeasonBookings.reduce((sum, booking) => sum + getBeatOutUsageForBooking(booking.id).used, 0);
  const activeSeasonLimit = activeSeasonBookings.reduce((sum, booking) => sum + getBeatOutUsageForBooking(booking.id).limit, 0);
  const availableRewards = rows.reduce((sum, row) => sum + Math.max(row.rewardStatus.availableRewards || 0, 0), 0);
  const documentedBeatOuts = rows.reduce((sum, row) => sum + row.entries.length, 0);

  const items = [
    {
      title: "Teilnehmer mit BEAT-OUT",
      value: rows.length,
      meta: "Gesamt | Personen mit mindestens einem eingetragenen BEAT-OUT",
    },
    {
      title: "Eingetragene BEAT-OUTs",
      value: documentedBeatOuts,
      meta: "Gesamt | bereinigte dokumentierte BEAT-OUT-Termine",
    },
    {
      title: "Aktive Season",
      value: activeSeason ? `${activeSeasonUsed}/${activeSeasonLimit}` : "–",
      meta: activeSeason ? `Aktive Season | genutzte BEAT-OUTs in ${activeSeason.name}` : "Aktive Season | noch keine aktive Season gewählt",
    },
    {
      title: "Gratis-Seasons offen",
      value: availableRewards,
      meta: "Gesamt | aktuell einlösbare Freistufen",
    },
  ];

  items.forEach((item) => {
    const card = document.createElement("article");
    card.className = "stat-card";
    card.innerHTML = `
      <h3>${escapeHtml(item.title)}</h3>
      <p class="hero-stat">${escapeHtml(String(item.value))}</p>
      <p class="stat-meta">${escapeHtml(item.meta)}</p>
    `;
    beatoutCards.appendChild(card);
  });

  const card = document.createElement("article");
  card.className = "stat-card dashboard-card";
  card.innerHTML = `
    <h3>BEAT-OUT Verlauf</h3>
    <p class="stat-meta">Gesamt | wann welcher Teilnehmer einen BEAT-OUT genommen hat und wie der aktuelle Stand aussieht.</p>
  `;

  const tableWrap = document.createElement("div");
  tableWrap.className = "table-wrap beatout-table-wrap";

  if (!rows.length) {
    tableWrap.innerHTML = '<p class="stat-meta">Noch keine BEAT-OUTs dokumentiert.</p>';
    card.appendChild(tableWrap);
    beatoutHistory.appendChild(card);
    return;
  }

  const table = document.createElement("table");
  table.className = "beatout-table";
  table.innerHTML = `
    <thead>
      <tr>
        <th>Teilnehmer</th>
        <th>Referenzbuchung</th>
        <th>Diese Season</th>
        <th>Gesamt</th>
        <th>Verlauf</th>
      </tr>
    </thead>
  `;

  const tbody = document.createElement("tbody");
  rows.forEach((row) => {
    const tr = document.createElement("tr");
    const referenceSeason = row.referenceBooking
      ? state.seasons.find((season) => season.id === row.referenceBooking.season_id) || null
      : null;
    const rewardMeta = row.rewardStatus.availableRewards > 0
      ? `${row.rewardStatus.availableRewards} ${row.referenceBooking?.package_type || row.rewardStatus.packageType} Gratis verfügbar`
      : `noch ${row.rewardStatus.remainingToNext} bis ${row.rewardStatus.nextMilestone}`;
    tr.innerHTML = `
      <td>
        <strong>${escapeHtml(row.fullName)}</strong>
        <div class="stat-meta">${escapeHtml(row.phone || "kein Kontakt hinterlegt")}</div>
      </td>
      <td>
        <strong>${escapeHtml(row.referenceBooking?.package_type || "-")}</strong>
        <div class="stat-meta">${escapeHtml(referenceSeason?.name || "keine Season-Buchung")}</div>
      </td>
      <td>
        <strong>${row.seasonUsage.used}/${row.seasonUsage.limit || 0}</strong>
        <div class="stat-meta">${activeSeason ? `Aktive Season | ${escapeHtml(activeSeason.name)}` : "keine aktive Season"}</div>
      </td>
      <td>
        <strong>${row.lifetimeTotal} BEAT-OUTs</strong>
        <div class="stat-meta">${escapeHtml(rewardMeta)}</div>
      </td>
      <td class="beatout-history-cell"></td>
    `;

    const historyCell = tr.querySelector(".beatout-history-cell");
    const historyList = document.createElement("div");
    historyList.className = "beatout-history-events";
    row.entries.forEach((entry) => {
      const pill = document.createElement("span");
      pill.className = "status-pill status-pill-info beatout-history-event";
      const dateLabel = entry.date ? formatCompactDateLabel(entry.date) : "ohne Datum";
      pill.textContent = `${dateLabel} | ${entry.courseName}`;
      pill.title = `${entry.date ? formatDateLabel(entry.date) : "ohne Datum"} | ${entry.seasonName}`;
      historyList.appendChild(pill);
    });
    historyCell.appendChild(historyList);
    tbody.appendChild(tr);
  });

  table.appendChild(tbody);
  tableWrap.appendChild(table);
  card.appendChild(tableWrap);
  beatoutHistory.appendChild(card);
}

function renderMonthlyOverview() {
  monthlyCards.innerHTML = "";
  monthlyCalendar.innerHTML = "";

  if (!state.courses.length) {
    monthlyCards.appendChild(emptyStateTemplate.content.cloneNode(true));
    return;
  }

  const monthSessions = getSessionsForMonth(getSelectedMonth());
  const monthCourseIds = new Set(monthSessions.map((session) => session.course_id));
  const monthRecordSessionIds = new Set(
    monthSessions.flatMap((session) => getGroupedSessionsForCourseDate(session).map((entry) => entry.id)),
  );
  const monthRecords = state.records.filter((record) => monthRecordSessionIds.has(record.session_id));
  const presentMarked = monthRecords.filter((record) => record.present).length;
  const totalMarked = monthRecords.length;
  const averageDisplay = totalMarked ? `${Math.round((presentMarked / totalMarked) * 100)}%` : "–";
  const averageMeta = totalMarked
    ? "Anwesenheit im Monat"
    : "noch keine dokumentierten Anwesenheiten";

  const items = [
    { title: "Termine im Monat", value: monthSessions.length, meta: `Monat | alle relevanten Termine im ${getSelectedMonthLabel()}` },
    { title: "Aktive Kurse", value: monthCourseIds.size, meta: "Monat | Kurse mit dokumentierten Sessions" },
    { title: "Monatsquote", value: averageDisplay, meta: totalMarked ? "Monat | dokumentierte Anwesenheit im Monat" : "Monat | noch keine dokumentierten Anwesenheiten" },
    { title: "Bester Teilnehmer", value: getTopParticipantName({ monthValue: getSelectedMonth() }), meta: `Monat | beste Monatsquote im ${getSelectedMonthLabel()}` },
  ];

  items.forEach((item) => {
    const card = document.createElement("article");
    card.className = "stat-card";
    card.innerHTML = `
      <h3>${escapeHtml(item.title)}</h3>
      <p class="hero-stat">${escapeHtml(item.value)}</p>
      <p class="stat-meta">${escapeHtml(item.meta)}</p>
    `;
    monthlyCards.appendChild(card);
  });

  renderMonthlyCalendarView(getSelectedMonth());
}

function renderMonthlyCalendarView(monthValue) {
  if (!monthlyCalendar) {
    return;
  }

  monthlyCalendar.innerHTML = "";
  const [year, month] = monthValue.split("-").map(Number);
  const eventsByDate = getMonthlyCalendarEvents(monthValue);
  const eventCounts = { session: 0, trial: 0, dropin: 0, override: 0 };
  eventsByDate.forEach((items) => {
    items.forEach((entry) => {
      if (Object.hasOwn(eventCounts, entry.type)) {
        eventCounts[entry.type] += 1;
      }
    });
  });

  const jumpToCalendarEntry = (entry) => {
    if (!entry?.courseId || !entry?.date) {
      return;
    }
    state.selectedCourseId = entry.courseId;
    state.attendanceSeasonId = entry.seasonId || null;
    if (attendanceDate) {
      attendanceDate.value = entry.date;
    }
    setActiveSection("#attendancePanel");
  };

  const title = document.createElement("div");
  title.className = "panel-heading monthly-calendar-heading";
  title.innerHTML = `
    <div>
      <p class="eyebrow">Kalender</p>
      <h3>${escapeHtml(getSelectedMonthLabel())}</h3>
    </div>
    <div class="monthly-calendar-actions">
      <button type="button" class="ghost" data-calendar-current-month>Aktuellen Monat</button>
    </div>
  `;
  monthlyCalendar.appendChild(title);

  title.querySelector("[data-calendar-current-month]")?.addEventListener("click", () => {
    if (monthPicker) {
      monthPicker.value = getCurrentMonth();
    }
    render();
  });

  const legend = document.createElement("div");
  legend.className = "monthly-calendar-legend";
  legend.innerHTML = `
    <span class="monthly-calendar-legend-item">
      <span class="monthly-calendar-legend-dot is-session"></span>
      ${eventCounts.session} Termine
    </span>
    <span class="monthly-calendar-legend-item">
      <span class="monthly-calendar-legend-dot is-trial"></span>
      ${eventCounts.trial} Probetrainings
    </span>
    <span class="monthly-calendar-legend-item">
      <span class="monthly-calendar-legend-dot is-dropin"></span>
      ${eventCounts.dropin} Drop-Ins
    </span>
    <span class="monthly-calendar-legend-item">
      <span class="monthly-calendar-legend-dot is-override"></span>
      ${eventCounts.override} Umbuchungen
    </span>
  `;
  monthlyCalendar.appendChild(legend);

  const weekdays = document.createElement("div");
  weekdays.className = "monthly-calendar-weekdays";
  ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"].forEach((label) => {
    const weekdayCell = document.createElement("span");
    weekdayCell.textContent = label;
    weekdays.appendChild(weekdayCell);
  });
  monthlyCalendar.appendChild(weekdays);

  const grid = document.createElement("div");
  grid.className = "monthly-calendar-grid";
  const firstDate = new Date(year, month - 1, 1);
  const daysInMonth = new Date(year, month, 0).getDate();
  const offset = (firstDate.getDay() + 6) % 7;
  const today = getToday();

  for (let index = 0; index < offset; index += 1) {
    const emptyCell = document.createElement("div");
    emptyCell.className = "monthly-calendar-day is-empty";
    grid.appendChild(emptyCell);
  }

  for (let day = 1; day <= daysInMonth; day += 1) {
    const dateValue = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    const dayEvents = eventsByDate.get(dateValue) || [];
    const dayCell = document.createElement("article");
    dayCell.className = `monthly-calendar-day${dayEvents.length ? " has-events" : ""}${dateValue === today ? " is-today" : ""}`;
    const dayHeader = document.createElement("div");
    dayHeader.className = "monthly-calendar-day-header";
    const dayNumber = document.createElement("strong");
    dayNumber.className = "monthly-calendar-day-number";
    dayNumber.textContent = String(day);
    const dayMeta = document.createElement("div");
    dayMeta.className = "monthly-calendar-day-meta";
    const weekdayLabel = document.createElement("span");
    weekdayLabel.textContent = new Date(`${dateValue}T00:00:00`).toLocaleDateString("de-DE", { weekday: "short" });
    dayMeta.appendChild(weekdayLabel);
    if (dayEvents.length) {
      const countLabel = document.createElement("span");
      countLabel.className = "monthly-calendar-day-count";
      countLabel.textContent = `${dayEvents.length} Einträge`;
      dayMeta.appendChild(countLabel);
    }
    dayHeader.appendChild(dayNumber);
    dayHeader.appendChild(dayMeta);
    if (dayEvents.find((entry) => entry.courseId && entry.date)) {
      dayHeader.classList.add("is-clickable");
      dayHeader.addEventListener("click", () => {
        jumpToCalendarEntry(dayEvents.find((entry) => entry.courseId && entry.date));
      });
    }
    dayCell.appendChild(dayHeader);

    const eventList = document.createElement("div");
    eventList.className = "monthly-calendar-event-list";
    dayEvents.slice(0, 5).forEach((entry) => {
      const eventButton = document.createElement("button");
      eventButton.type = "button";
      eventButton.className = `monthly-calendar-event monthly-calendar-event-${entry.type}`;
      eventButton.innerHTML = `
        <span class="monthly-calendar-event-title">${escapeHtml(entry.label)}</span>
        ${entry.meta ? `<span class="monthly-calendar-event-meta">${escapeHtml(entry.meta)}</span>` : ""}
      `;
      if (entry.meta) {
        eventButton.title = entry.meta;
      }
      if (entry.courseId && entry.date) {
        eventButton.addEventListener("click", () => jumpToCalendarEntry(entry));
      } else {
        eventButton.disabled = true;
      }
      eventList.appendChild(eventButton);
    });

    if (dayEvents.length > 5) {
      const overflow = document.createElement("button");
      overflow.type = "button";
      overflow.className = "monthly-calendar-more";
      overflow.textContent = `+${dayEvents.length - 5} weitere`;
      const firstActionable = dayEvents.find((entry) => entry.courseId && entry.date);
      if (firstActionable) {
        overflow.addEventListener("click", () => jumpToCalendarEntry(firstActionable));
      } else {
        overflow.disabled = true;
      }
      eventList.appendChild(overflow);
    }

    dayCell.appendChild(eventList);
    grid.appendChild(dayCell);
  }

  monthlyCalendar.appendChild(grid);
}

function getMonthlyCalendarEvents(monthValue) {
  const events = new Map();
  const appendEvent = (dateValue, event) => {
    if (!events.has(dateValue)) {
      events.set(dateValue, []);
    }
    events.get(dateValue).push(event);
  };

  const monthSessions = getSessionsForMonth(monthValue);
  monthSessions.forEach((session) => {
    const course = state.courses.find((entry) => entry.id === session.course_id) || null;
    const season = session.season_id
      ? state.seasons.find((entry) => entry.id === session.season_id) || null
      : null;
    appendEvent(session.session_date, {
      type: "session",
      label: `${course?.weekday || "Termin"} ${course?.time ? course.time : ""}`.trim(),
      meta: `${course?.name || "Kurs"}${season ? ` | ${season.name}` : ""}`,
      courseId: session.course_id,
      seasonId: session.season_id || null,
      date: session.session_date,
    });
  });

  state.trialRequests
    .filter((trial) => trial.status !== "konvertiert" && trial.status !== "abgesagt")
    .forEach((trial) => {
      const session = trial.attendance_session_id
        ? state.sessions.find((entry) => entry.id === trial.attendance_session_id) || null
        : null;
      if (!session || !String(session.session_date || "").startsWith(monthValue)) {
        return;
      }
      appendEvent(session.session_date, {
        type: "trial",
        label: `Probe: ${trial.full_name}`,
        meta: formatTrialSessionLabel(trial),
        courseId: session.course_id,
        seasonId: session.season_id || null,
        date: session.session_date,
      });
    });

  state.dropInBookings
    .filter((entry) => !entry.archived_at && entry.status !== "abgesagt")
    .forEach((dropIn) => {
      const session = dropIn.attendance_session_id
        ? state.sessions.find((entry) => entry.id === dropIn.attendance_session_id) || null
        : null;
      if (!session || !String(session.session_date || "").startsWith(monthValue)) {
        return;
      }
      appendEvent(session.session_date, {
        type: "dropin",
        label: `${getSingleBookingLabel(dropIn)}: ${dropIn.full_name}`,
        meta: formatDropInSessionLabel(dropIn),
        courseId: session.course_id,
        seasonId: session.season_id || null,
        date: session.session_date,
      });
    });

  state.sessionOverrides.forEach((override) => {
    const targetSession = state.sessions.find((entry) => entry.id === override.target_session_id) || null;
    const sourceSession = state.sessions.find((entry) => entry.id === override.source_session_id) || null;
    const participant = state.participants.find((entry) => entry.id === override.participant_id) || null;
    if (!targetSession || !String(targetSession.session_date || "").startsWith(monthValue)) {
      return;
    }
    appendEvent(targetSession.session_date, {
      type: "override",
      label: `Umbuchung: ${participant?.full_name || "Teilnehmer"}`,
      meta: sourceSession ? `von ${formatDateLabel(sourceSession.session_date)}` : "Einzeltermin-Umbuchung",
      courseId: targetSession.course_id,
      seasonId: targetSession.season_id || null,
      date: targetSession.session_date,
    });
  });

  events.forEach((items, key) => {
    items.sort((left, right) => {
      const order = { session: 0, trial: 1, dropin: 2, override: 3 };
      return (order[left.type] ?? 99) - (order[right.type] ?? 99);
    });
    events.set(key, items);
  });

  return events;
}

function renderReportPreview() {
  reportPreview.innerHTML = "";

  if (!state.courses.length) {
    reportPreview.appendChild(emptyStateTemplate.content.cloneNode(true));
    return;
  }

  const selectedCourse = getSelectedCourse();
  const items = [
    {
      title: "Report-Fokus",
      value: selectedCourse ? selectedCourse.name : "Alle Kurse",
      meta: `Report | Grundlage ist ${getSelectedMonthLabel()}`,
    },
    {
      title: "Aktiver Filter",
      value: state.participantSearch || "Kein Filter",
      meta: "Report | wirkt auf Listen und Export",
    },
    {
      title: "Unter 60%",
      value: getLowAttendanceParticipants({ monthValue: getSelectedMonth() }).length,
      meta: `Report | Teilnehmer unter 60% im ${getSelectedMonthLabel()}`,
    },
  ];

  items.forEach((item) => {
    const card = document.createElement("article");
    card.className = "stat-card";
    card.innerHTML = `
      <h3>${escapeHtml(item.title)}</h3>
      <p class="hero-stat">${escapeHtml(item.value)}</p>
      <p class="stat-meta">${escapeHtml(item.meta)}</p>
    `;
    reportPreview.appendChild(card);
  });
}

function getAttendanceRecordForSessionParticipant(sessionId, participantId) {
  if (!sessionId || !participantId) {
    return null;
  }

  return state.records.find((entry) => {
    return entry.session_id === sessionId && entry.participant_id === participantId;
  }) || null;
}

function getAttendanceStateFromRecord(record) {
  if (!record) {
    return "open";
  }
  return record.present ? "present" : "absent";
}

async function setAttendanceState(courseId, participantId, requestedState) {
  const course = state.courses.find((entry) => entry.id === courseId);
  if (!course || !canEditCourse(course)) {
    return;
  }

  const sessionDate = getEffectiveAttendanceDate();
  const session = getSessionForCourseAndDate(courseId, sessionDate);
  const currentRecord = getAttendanceRecordForSessionParticipant(session?.id, participantId);
  const currentState = getAttendanceStateFromRecord(currentRecord);
  const nextState = currentState === requestedState ? "open" : requestedState;

  if (state.isOffline) {
    applyLocalAttendanceChange(
      courseId,
      participantId,
      sessionDate,
      nextState === "open" ? null : nextState === "present",
    );
    queueOfflineAction({
      type: "set-attendance",
      payload: { courseId, participantId, sessionDate, nextState },
    });
    persistOfflineCache();
    render();
    notify(
      nextState === "present"
        ? "Anwesenheit offline gespeichert und vorgemerkt."
        : nextState === "absent"
          ? "Abwesenheit offline gespeichert und vorgemerkt."
          : "Anwesenheitsstatus offline zurückgesetzt und vorgemerkt.",
    );
    return;
  }

  const success = await saveAttendanceState(courseId, participantId, sessionDate, nextState);
  if (!success) {
    return;
  }

  applyLocalAttendanceChange(
    courseId,
    participantId,
    sessionDate,
    nextState === "open" ? null : nextState === "present",
  );
  markOptimisticVisibility("records", 60000);
  state.acceptEmptyFetch.records = false;
  if (nextState !== "open") {
    await clearBeatOutForParticipantSession(participantId, sessionDate, courseId);
  }

  persistOfflineCache();
  render();
  notify(
    nextState === "present"
      ? "Anwesenheit bestätigt."
      : nextState === "absent"
        ? "Abwesenheit eingetragen."
        : "Anwesenheitsstatus zurückgesetzt.",
  );

  await refreshVisibleData({ context: "Attendance refresh", silent: true });
}

async function toggleBeatOut(courseId, participantId) {
  const course = state.courses.find((entry) => entry.id === courseId);
  const participant = state.participants.find((entry) => entry.id === participantId);
  if (!course || !participant || !canEditCourse(course)) {
    return;
  }

  if (state.isOffline) {
    notify("BEAT-OUTs können aktuell nur online eingetragen werden.", true);
    return;
  }

  const sessionDate = getEffectiveAttendanceDate();
  let sessionId;
  try {
    sessionId = await ensureSession(courseId, sessionDate);
  } catch (error) {
    notify(error.message, true);
    return;
  }

  const currentSession = state.sessions.find((entry) => entry.id === sessionId) || null;
  const booking = getParticipantSeasonBooking(participant, {
    seasonId: currentSession?.season_id || participant.season_id || state.attendanceSeasonId || state.selectedSeasonId || null,
  });
  if (!booking) {
    notify("BEAT-OUT ist nur für Season-Buchungen verfügbar.", true);
    return;
  }

  const existingEntry = getBeatOutEntryForParticipantSession(participantId, sessionId);
  if (existingEntry) {
    const { error } = await state.supabase
      .from("beat_out_entries")
      .delete()
      .eq("id", existingEntry.id);

    if (error) {
      notify(getFriendlySupabaseMessage(error, "BEAT-OUT konnte nicht entfernt werden."), true);
      return;
    }

    await saveAttendanceState(courseId, participantId, sessionDate, "open");
    state.beatOutEntries = state.beatOutEntries.filter((entry) => entry.id !== existingEntry.id);
    applyLocalAttendanceChange(courseId, participantId, sessionDate, null);
    markOptimisticVisibility("records", 60000);
    markOptimisticVisibility("beatOutEntries", 60000);
    state.acceptEmptyFetch.records = false;
    state.acceptEmptyFetch.beatOutEntries = false;
    persistOfflineCache();
    render();
    notify(`BEAT-OUT für ${participant.full_name} wurde entfernt.`);
    await refreshVisibleData({ context: "Beat-out refresh", silent: true });
    return;
  }

  const usage = getBeatOutUsageForBooking(booking.id);
  if (usage.used >= usage.limit) {
    notify(`${booking.full_name} hat in dieser Season bereits alle ${usage.limit} BEAT-OUTs verbraucht.`, true);
    return;
  }

  const insertResult = await state.supabase
    .from("beat_out_entries")
    .insert({
      session_id: sessionId,
      participant_id: participantId,
      season_booking_id: booking.id,
    });

  if (insertResult.error) {
    notify(getFriendlySupabaseMessage(insertResult.error, "BEAT-OUT konnte nicht gespeichert werden."), true);
    return;
  }

  await saveAttendanceState(courseId, participantId, sessionDate, "open");
  state.beatOutEntries = [
    {
      id: `local-beatout:${sessionId}:${participantId}`,
      session_id: sessionId,
      participant_id: participantId,
      season_booking_id: booking.id,
      created_at: new Date().toISOString(),
    },
    ...state.beatOutEntries.filter((entry) => !(entry.session_id === sessionId && entry.participant_id === participantId)),
  ];
  applyLocalAttendanceChange(courseId, participantId, sessionDate, null);
  markOptimisticVisibility("records", 60000);
  markOptimisticVisibility("beatOutEntries", 60000);
  state.acceptEmptyFetch.records = false;
  state.acceptEmptyFetch.beatOutEntries = false;
  persistOfflineCache();
  render();
  notify(`BEAT-OUT für ${participant.full_name} wurde eingetragen.`);
  await refreshVisibleData({ context: "Beat-out refresh", silent: true });
}

async function setAttendanceForAll(value) {
  const course = getSelectedCourse();
  if (!course || !canEditCourse(course)) {
    return;
  }

  const sessionDate = attendanceDate.value || getToday();
  const session = getSessionForCourseAndDate(course.id, sessionDate);
  const attendanceParticipants = getAttendanceParticipantsForCourse(course.id, session?.id);

  if (state.isOffline) {
    attendanceParticipants.forEach((participant) => {
      applyLocalAttendanceChange(course.id, participant.id, sessionDate, value);
    });
    queueOfflineAction({
      type: "set-attendance-all",
      payload: { courseId: course.id, sessionDate, value },
    });
    persistOfflineCache();
    render();
    notify("Sammeländerung offline gespeichert.");
    return;
  }

  let sessionId;
  try {
    sessionId = await ensureSession(course.id, sessionDate);
  } catch (error) {
    notify(error.message, true);
    return;
  }

  const payload = attendanceParticipants.map((participant) => ({
    session_id: sessionId,
    participant_id: participant.id,
    present: value,
  }));

  if (!payload.length) {
    return;
  }

  const { error } = await state.supabase
    .from("attendance_records")
    .upsert(payload, {
      onConflict: "session_id,participant_id",
    });

  if (error) {
    notify(error.message, true);
    return;
  }

  if (value) {
    const participantIds = attendanceParticipants.map((participant) => participant.id);
    if (participantIds.length) {
      const beatOutDeleteResult = await state.supabase
        .from("beat_out_entries")
        .delete()
        .eq("session_id", sessionId)
        .in("participant_id", participantIds);

      if (beatOutDeleteResult.error) {
        notify(getFriendlySupabaseMessage(beatOutDeleteResult.error, "BEAT-OUTs konnten nicht bereinigt werden."), true);
      }
    }
  }

  await fetchSupportData();
  persistOfflineCache();
  render();
}

async function ensureSession(courseId, sessionDate) {
  const existing = getSessionForCourseAndDate(courseId, sessionDate);
  if (existing && !String(existing.id).startsWith("offline:")) {
    return existing.id;
  }

  const insertResult = await state.supabase
    .from("attendance_sessions")
    .insert({
      course_id: courseId,
      session_date: sessionDate,
      season_id: resolveSeasonIdForSession(sessionDate),
      created_by: state.session.user.id,
    })
      .select("id, course_id, session_date, season_id")
    .single();

  if (insertResult.error) {
    const normalizedMessage = String(insertResult.error.message || "").toLowerCase();
    if (normalizedMessage.includes("duplicate") || normalizedMessage.includes("unique")) {
      const existingResult = await state.supabase
        .from("attendance_sessions")
      .select("id, course_id, session_date, season_id")
        .eq("course_id", courseId)
        .eq("session_date", sessionDate)
        .single();

      if (existingResult.error) {
        throw new Error(existingResult.error.message);
      }

      state.sessions = [
        existingResult.data,
        ...state.sessions.filter((session) => session.id !== existingResult.data.id),
      ];
      return existingResult.data.id;
    }

    throw new Error(insertResult.error.message);
  }

  state.sessions = [
    insertResult.data,
    ...state.sessions.filter((session) => session.id !== insertResult.data.id),
  ];
  return insertResult.data.id;
}

async function createPlannedSessions(mode) {
  const course = getSelectedCourse();
  if (!course || !canEditCourse(course)) {
    return;
  }

  const dates = mode === "month"
    ? getMonthCourseDates(course, getSelectedMonth())
    : getUpcomingCourseDates(course, 4);

  if (!dates.length) {
    notify("Für diesen Kurs konnten keine Termine berechnet werden.", true);
    return;
  }

  const payload = dates
    .filter((date) => !getSessionForCourseAndDate(course.id, date))
    .map((date) => ({
      course_id: course.id,
      session_date: date,
      season_id: resolveSeasonIdForSession(date),
      created_by: state.session.user.id,
    }));

  if (!payload.length) {
    notify("Alle berechneten Termine sind bereits angelegt.");
    return;
  }

  if (state.isOffline) {
    payload.forEach((entry) => {
      ensureLocalSession(entry.course_id, entry.session_date);
    });
    queueOfflineAction({
      type: "create-sessions",
      payload: {
        courseId: course.id,
        dates: payload.map((entry) => entry.session_date),
      },
    });
    persistOfflineCache();
    render();
    notify(`${payload.length} Termine offline vorgemerkt.`);
    return;
  }

  const { error } = await state.supabase
    .from("attendance_sessions")
    .insert(payload);

  if (error) {
    notify(error.message, true);
    return;
  }

  await fetchSupportData();
  persistOfflineCache();
  render();
  notify(`${payload.length} Termine wurden angelegt.`);
}

function exportSelectedCourseCsv() {
  const course = getSelectedCourse();
  if (!course) {
    notify("Bitte zuerst einen Kurs auswählen.", true);
    return;
  }

  const sessions = getSessionsForCourse(course.id);
  const participants = getParticipantsForCourse(course.id);
  const rows = [
    ["Teilnehmer", "Telefon", ...sessions.map((session) => session.session_date), "Anwesenheitsquote"],
  ];

  participants.forEach((participant) => {
    const marks = sessions.map((session) => {
      const record = getRecordsForSession(session.id).find((entry) => entry.participant_id === participant.id);
      const beatOutEntry = getBeatOutEntryForParticipantSession(participant.id, session.id);
      if (record?.present) {
        return "Anwesend";
      }
      return beatOutEntry ? "BEAT-OUT" : "Abwesend";
    });
    rows.push([
      participant.full_name,
      participant.phone,
      ...marks,
      `${getParticipantAnalysisSummary(participant).rate}%`,
    ]);
  });

  downloadCsv(`${slugify(course.name)}-anwesenheit.csv`, rows);
}

function exportMonthlyReportCsv() {
  const monthSessions = getSessionsForMonth(getSelectedMonth());
  const rows = [["Monat", "Kurs", "Trainer", "Termin", "Teilnehmer", "Anwesend", "Quote"]];

  monthSessions.forEach((session) => {
    const course = state.courses.find((entry) => entry.id === session.course_id);
    getParticipantsForCourse(session.course_id).forEach((participant) => {
      const record = getRecordsForSession(session.id).find((entry) => entry.participant_id === participant.id);
      const beatOutEntry = getBeatOutEntryForParticipantSession(participant.id, session.id);
      rows.push([
        getSelectedMonthLabel(),
        course?.name || "-",
        getCourseTrainerName(course),
        session.session_date,
        participant.full_name,
        record?.present ? "Ja" : beatOutEntry ? "BEAT-OUT" : "Nein",
        `${getParticipantAnalysisSummary(participant).rate}%`,
      ]);
    });
  });

  downloadCsv(`beatfield-monatsreport-${getSelectedMonth()}.csv`, rows);
  notify("Monatsreport exportiert.");
}

function exportLeaderboardCsv() {
  const rows = [["Kurs", "Teilnehmer", "Telefon", "Anwesenheitsquote", "Gezählte Termine"]];

  getAnalysisParticipantEntries()
    .sort((left, right) => right.rate - left.rate)
    .forEach((entry) => {
      rows.push([
        entry.courseLabel,
        entry.name,
        entry.phone,
        `${entry.rate}%`,
        entry.summary.total,
      ]);
    });

  downloadCsv(`beatfield-ranking-${getSelectedMonth()}.csv`, rows);
  notify("Anwesenheitsranking exportiert.");
}

function exportTrainerReportCsv() {
  const rows = [["Trainer", "Kurse", "Termine", "Teilnehmer", "Durchschnitt"]];

  const trainerSummaries = getTrainerSummaries();

  trainerSummaries.forEach((trainer) => {
    const trainerCourses = state.courses.filter((course) => getCourseTrainerKey(course) === trainer.key);
    const trainerSessions = trainerCourses.flatMap((course) => getSessionsForCourse(course.id));
    const trainerParticipants = trainerCourses.flatMap((course) => getParticipantsForCourse(course.id));
    const trainerAggregate = trainerCourses.reduce((aggregate, course) => {
      const courseAggregate = getCourseAttendanceAggregate(course.id);
      return {
        present: aggregate.present + courseAggregate.present,
        total: aggregate.total + courseAggregate.total,
      };
    }, { present: 0, total: 0 });
    const average = trainerAggregate.total
      ? Math.round((trainerAggregate.present / trainerAggregate.total) * 100)
      : 0;

    rows.push([
      trainer.name,
      trainerCourses.length,
      trainerSessions.length,
      trainerParticipants.length,
      `${average}%`,
    ]);
  });

  downloadCsv(`beatfield-trainerreport-${getSelectedMonth()}.csv`, rows);
  notify("Trainerreport exportiert.");
}

function downloadCsv(filename, rows) {
  const csvContent = rows.map((row) => row.map(escapeCsvValue).join(";")).join("\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  downloadBlob(filename, blob);
}

function downloadBlob(filename, blob) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function calculateAttendanceRate(courseId, participantId) {
  const participant = state.participants.find((entry) => entry.id === participantId) || null;
  if (!participant) {
    return 0;
  }

  return getParticipantAnalysisSummary(participant).rate;
}

function getParticipantAttendanceSummary(participant, seasonId = state.attendanceSeasonId) {
  if (!participant?.course_id || !participant?.id) {
    return { present: 0, total: 0, rate: 0 };
  }

  const booking = getParticipantSeasonBooking(participant);
  const today = getToday();
  let sessions = getSessionsForCourse(participant.course_id).filter((session) => session.session_date <= today);

  if (seasonId) {
    const season = state.seasons.find((entry) => entry.id === seasonId) || null;
    sessions = sessions.filter((session) => {
      if (session.season_id === seasonId) {
        return true;
      }
      if (!season) {
        return false;
      }
      return session.session_date >= season.start_date && session.session_date <= season.end_date;
    });
  }

  if (booking?.start_date) {
    sessions = sessions.filter((session) => session.session_date >= booking.start_date);
  }

  const excludedSessionIds = new Set(
    state.sessionExclusions
      .filter((entry) => entry.participant_id === participant.id)
      .map((entry) => entry.session_id),
  );

  const movedOutSessionIds = new Set(
    state.sessionOverrides
      .filter((entry) => entry.participant_id === participant.id)
      .map((entry) => entry.source_session_id),
  );

  sessions = sessions.filter((session) => !excludedSessionIds.has(session.id) && !movedOutSessionIds.has(session.id));

  const total = sessions.length;
  if (!total) {
    return { present: 0, total: 0, rate: 0 };
  }

  const sessionIds = new Set(sessions.map((session) => session.id));
  const present = state.records.filter((record) => {
    return sessionIds.has(record.session_id) && record.participant_id === participant.id && record.present;
  }).length;

  return {
    present,
    total,
    rate: Math.round((present / total) * 100),
  };
}

function getSeasonBookingAttendanceSummary(booking, participant) {
  if (!booking?.id) {
    return getParticipantAttendanceSummary(participant, state.attendanceSeasonId);
  }

  const season = state.seasons.find((entry) => entry.id === booking.season_id) || null;
  if (!season) {
    return getParticipantAttendanceSummary(participant, state.attendanceSeasonId);
  }

  const relevantWeekdays = new Set((booking.selected_days || []).map((day) => normalizeWeekdayLabel(day)));
  let sessions = state.sessions.filter((session) => {
    if (session.season_id !== booking.season_id) {
      return false;
    }
    const course = state.courses.find((entry) => entry.id === session.course_id) || null;
    if (!course) {
      return false;
    }
    return trainingManagement.allows(booking,session.session_date,course.id) && (trainingManagement.hasDayChanges(booking.id) || relevantWeekdays.has(normalizeWeekdayLabel(course.weekday)));
  });

  if (booking.start_date) {
    sessions = sessions.filter((session) => session.session_date >= booking.start_date);
  }

  const linkedParticipantIds = new Set(getLinkedParticipantsForBooking(booking, participant).map((entry) => entry.id));
  if (participant?.id) {
    linkedParticipantIds.add(participant.id);
  }

  const relatedOverrides = state.sessionOverrides.filter((entry) => {
    return entry.season_booking_id === booking.id || linkedParticipantIds.has(entry.participant_id);
  });
  const relatedExclusions = state.sessionExclusions.filter((entry) => {
    return entry.season_booking_id === booking.id || linkedParticipantIds.has(entry.participant_id);
  });

  const excludedSessionIds = new Set(relatedExclusions.map((entry) => entry.session_id));
  const sourceOverrideIds = new Set(relatedOverrides.map((entry) => entry.source_session_id));
  const targetOverrideIds = new Set(relatedOverrides.map((entry) => entry.target_session_id));

  const sessionMap = new Map(
    sessions
      .filter((session) => !excludedSessionIds.has(session.id) && !sourceOverrideIds.has(session.id))
      .map((session) => [session.id, session]),
  );

  targetOverrideIds.forEach((sessionId) => {
    const session = state.sessions.find((entry) => entry.id === sessionId) || null;
    if (!session || excludedSessionIds.has(session.id)) {
      return;
    }
    sessionMap.set(session.id, session);
  });

  const relevantSessions = Array.from(sessionMap.values());
  const total = relevantSessions.length;
  if (!total) {
    return { present: 0, total: 0, rate: 0 };
  }

  const sessionIds = new Set(relevantSessions.map((session) => session.id));
  const present = state.records.filter((record) => {
    return sessionIds.has(record.session_id) && linkedParticipantIds.has(record.participant_id) && record.present;
  }).length;

  return {
    present,
    total,
    rate: Math.round((present / total) * 100),
  };
}

function getParticipantAttendanceRate(participant) {
  if (!participant?.course_id || !participant?.id) {
    return 0;
  }

  return getParticipantAttendanceSummary(participant, null).rate;
}

function getLinkedParticipantsForBooking(booking, participant = null) {
  if (!booking?.id) {
    return participant ? [participant] : [];
  }

  const linkedParticipants = state.participants.filter((entry) => entry.season_booking_id === booking.id);
  if (participant?.id && !linkedParticipants.some((entry) => entry.id === participant.id)) {
    linkedParticipants.push(participant);
  }
  return linkedParticipants;
}

function getParticipantAnalysisSummary(participant, options = {}) {
  const { seasonId = participant?.season_id || null } = options;
  const booking = getParticipantSeasonBooking(participant);
  if (booking) {
    return getSeasonBookingAttendanceSummary(booking, participant);
  }
  return getParticipantAttendanceSummary(participant, seasonId);
}

function getAnalysisParticipantEntries(options = {}) {
  const { monthValue = null } = options;
  const entries = new Map();

  state.courses.forEach((course) => {
    getParticipantsForCourse(course.id).forEach((participant) => {
      const booking = getParticipantSeasonBooking(participant);
      const key = booking?.id ? `booking:${booking.id}` : `participant:${participant.id}`;
      if (entries.has(key)) {
        return;
      }

      const linkedParticipants = booking ? getLinkedParticipantsForBooking(booking, participant) : [participant];
      const courseNames = Array.from(new Set(
        linkedParticipants
          .map((entry) => state.courses.find((courseEntry) => courseEntry.id === entry.course_id)?.name || null)
          .filter(Boolean),
      ));
      let summary = getParticipantAnalysisSummary(participant);
      if (monthValue) {
        const relevantSessions = getSessionsForMonth(monthValue).filter((session) => {
          return linkedParticipants.some((entry) => entry.course_id === session.course_id);
        });
        const relevantGroupedSessionIds = new Set(
          relevantSessions.flatMap((session) => getGroupedSessionsForCourseDate(session).map((entry) => entry.id)),
        );
        const present = state.records.filter((record) => {
          return relevantGroupedSessionIds.has(record.session_id)
            && linkedParticipants.some((entry) => entry.id === record.participant_id)
            && record.present;
        }).length;
        const total = relevantSessions.length;
        summary = {
          present,
          total,
          rate: total ? Math.round((present / total) * 100) : 0,
        };
      }

      entries.set(key, {
        key,
        participant,
        booking,
        linkedParticipants,
        name: participant.full_name,
        phone: participant.phone || "",
        courseLabel: courseNames.join(" / ") || (state.courses.find((entry) => entry.id === participant.course_id)?.name || "-"),
        summary,
        rate: summary.rate,
      });
    });
  });

  return Array.from(entries.values());
}

function getGroupedSessionsForCourseDate(session) {
  if (!session?.course_id || !session?.session_date) {
    return [];
  }

  return state.sessions.filter((entry) => {
    return entry.course_id === session.course_id
      && entry.session_date === session.session_date;
  });
}

function getAnalysisRosterForSession(session, preferredSeasonId = null) {
  if (!session?.course_id || !session?.session_date) {
    return [];
  }

  const previousSeasonId = state.attendanceSeasonId;
  const previousDate = attendanceDate?.value || "";

  state.attendanceSeasonId = preferredSeasonId || session.season_id || null;
  if (attendanceDate) {
    attendanceDate.value = session.session_date;
  }

  const roster = getAttendanceParticipantsForCourse(session.course_id, session.id)
    .filter((participant) => !participant.is_trial && !participant.is_dropin);

  state.attendanceSeasonId = previousSeasonId;
  if (attendanceDate) {
    attendanceDate.value = previousDate;
  }

  return roster;
}

function getCourseAttendanceAggregate(courseId, options = {}) {
  const { monthValue = null } = options;
  const today = getToday();
  const preferredSeasonId = getPreferredAnalysisSeasonId();
  const sessions = getDistinctSessionsByCourseDate(
    getSessionsForCourse(courseId),
    preferredSeasonId,
  )
    .filter((session) => session.session_date <= today)
    .filter((session) => !monthValue || String(session.session_date || "").startsWith(monthValue));

  let present = 0;
  let total = 0;

  sessions.forEach((session) => {
    const participants = getAnalysisRosterForSession(session, preferredSeasonId);
    const groupedSessionIds = new Set(getGroupedSessionsForCourseDate(session).map((entry) => entry.id));
    participants.forEach((participant) => {
      const record = state.records.find((entry) => {
        return groupedSessionIds.has(entry.session_id) && entry.participant_id === participant.id;
      }) || null;
      const isPresent = Boolean(record?.present);
      total += 1;
      if (isPresent) {
        present += 1;
      }
    });
  });

  return {
    present,
    total,
    rate: total ? Math.round((present / total) * 100) : null,
  };
}

function getMonthAttendanceAggregate(monthValue) {
  return state.courses.reduce((aggregate, course) => {
    const courseAggregate = getCourseAttendanceAggregate(course.id, { monthValue });
    return {
      present: aggregate.present + courseAggregate.present,
      total: aggregate.total + courseAggregate.total,
      rate: null,
    };
  }, { present: 0, total: 0, rate: null });
}

function getAnalysisParticipantsForSession(session) {
  if (!session?.course_id || !session?.session_date) {
    return [];
  }

  const baseParticipants = state.participants.filter((participant) => {
    if (participant.course_id !== session.course_id) {
      return false;
    }
    if (session.season_id && participant.season_id !== session.season_id) {
      return false;
    }
    const booking = getParticipantSeasonBooking(participant);
    return bookingAppliesToSessionDate(booking, session.session_date);
  });

  const excludedParticipantIds = new Set(
    state.sessionExclusions
      .filter((entry) => entry.session_id === session.id)
      .map((entry) => entry.participant_id),
  );

  const movedOutIds = new Set(
    state.sessionOverrides
      .filter((entry) => entry.source_session_id === session.id)
      .map((entry) => entry.participant_id),
  );

  const roster = baseParticipants.filter((participant) => {
    return !excludedParticipantIds.has(participant.id) && !movedOutIds.has(participant.id);
  });
  const rosterIds = new Set(roster.map((participant) => participant.id));

  state.sessionOverrides
    .filter((entry) => entry.target_session_id === session.id)
    .forEach((entry) => {
      const participant = state.participants.find((item) => item.id === entry.participant_id) || null;
      if (!participant) {
        return;
      }
      if (session.season_id && participant.season_id !== session.season_id) {
        return;
      }
      if (excludedParticipantIds.has(participant.id) || rosterIds.has(participant.id)) {
        return;
      }
      roster.push(participant);
      rosterIds.add(participant.id);
    });

  return roster;
}

function getParticipantSeasonAttendanceRate(participant, seasonId) {
  if (!participant?.course_id || !participant?.id || !seasonId) {
    return getParticipantAttendanceRate(participant);
  }

  return getParticipantAttendanceSummary(participant, seasonId).rate;
}

function getSelectedCourse() {
  return state.courses.find((course) => course.id === state.selectedCourseId) || null;
}

function syncCourseFormToSelection() {
  if (!courseForm) {
    return;
  }

  const course = getSelectedCourse();
  if (!course || state.editingCourseId !== course.id) {
    return;
  }

  courseForm.elements.name.value = course.name || "";
  courseForm.elements.location.value = course.location || "";
  courseForm.elements.weekday.value = normalizeWeekdayLabel(course.weekday) || "Montag";
  courseForm.elements.time.value = course.time || "";
  courseForm.elements.trainerId.value = formatTrainerSelectionValue(course.trainer_id, course.trainer_directory_id);
}

function startCourseEdit(courseId) {
  state.selectedCourseId = courseId;
  state.editingCourseId = courseId;
  const course = getSelectedCourse();
  if (course?.special_date) {
    state.attendanceSeasonId = null;
    attendanceDate.value = course.special_date;
    state.attendanceFocusedSessionId = state.sessions.find(session => session.course_id === courseId && session.session_date === course.special_date)?.id || null;
    state.attendanceStandaloneFocus = null;
  }
  syncCourseFormToSelection();
}

function resetCourseForm() {
  state.editingCourseId = null;
  courseForm?.reset();
}

function getSelectedSeason() {
  return state.seasons.find((season) => season.id === state.attendanceSeasonId) || null;
}

function getParticipantsForCourse(courseId, selectedSeasonId = state.attendanceSeasonId) {
  return state.participants.filter((participant) => {
    if (participant.course_id !== courseId) {
      return false;
    }

    if (!selectedSeasonId) {
      return true;
    }

    return participant.season_id === selectedSeasonId;
  });
}

function getStandaloneEntrySession(entry) {
  if (!entry?.attendance_session_id) {
    return null;
  }
  return state.sessions.find((session) => session.id === entry.attendance_session_id) || null;
}

function getAttendanceStandaloneFocusSession(courseId = null) {
  const focus = state.attendanceStandaloneFocus;
  if (!focus) {
    return null;
  }

  if (focus.type === "trial") {
    const trial = state.trialRequests.find((entry) => entry.id === focus.id) || null;
    const session = getStandaloneEntrySession(trial);
    if (!session) {
      return null;
    }
    if (courseId && session.course_id !== courseId) {
      return null;
    }
    return session;
  }

  if (focus.type === "dropin") {
    const dropIn = state.dropInBookings.find((entry) => entry.id === focus.id) || null;
    const session = getStandaloneEntrySession(dropIn);
    if (!session) {
      return null;
    }
    if (courseId && session.course_id !== courseId) {
      return null;
    }
    return session;
  }

  return null;
}

function bookingAppliesToSessionDate(booking, sessionDate) {
  if(booking?.id && sessionDate && !trainingManagement.allows(booking,sessionDate,null))return false;
  if (!booking?.start_date || !sessionDate) {
    return true;
  }
  return booking.start_date <= sessionDate;
}

function standaloneEntryMatchesCourseDate(entry, courseId, sessionId, activeSessionDate) {
  const linkedSession = getStandaloneEntrySession(entry);
  const resolvedCourseId = linkedSession?.course_id || entry?.course_id || null;
  const resolvedDate = linkedSession?.session_date || null;

  if (sessionId && entry?.attendance_session_id === sessionId) {
    return true;
  }

  if (activeSessionDate && resolvedCourseId === courseId && resolvedDate === activeSessionDate) {
    return true;
  }

  return false;
}

function getAttendanceParticipantsForCourse(courseId, sessionId = null) {
  const activeSession = state.sessions.find((session) => session.id === sessionId) || null;
  const rosterSeasonId = activeSession ? activeSession.season_id : state.attendanceSeasonId;
  const baseParticipants = getParticipantsForCourse(courseId, rosterSeasonId);
  const activeSessionDate = activeSession?.session_date || attendanceDate?.value || null;
  if (!sessionId && !activeSessionDate) {
    return baseParticipants;
  }

  const excludedParticipantIds = new Set(
    state.sessionExclusions
      .filter((entry) => !sessionId || entry.session_id === sessionId)
      .map((entry) => entry.participant_id),
  );

  const movedOutIds = new Set(
    state.sessionOverrides
      .filter((entry) => !sessionId || entry.source_session_id === sessionId)
      .map((entry) => entry.participant_id),
  );

  const roster = baseParticipants.filter((participant) => {
    if (movedOutIds.has(participant.id)) {
      return false;
    }
    if (excludedParticipantIds.has(participant.id)) {
      return false;
    }
    const booking = getParticipantSeasonBooking(participant);
    return bookingAppliesToSessionDate(booking, activeSessionDate) && trainingManagement.allows(booking,activeSessionDate,courseId);
  });
  const rosterIds = new Set(roster.map((participant) => participant.id));

  state.sessionOverrides
    .filter((entry) => {
      if (sessionId && entry.target_session_id === sessionId) {
        return true;
      }
      if (!activeSessionDate) {
        return false;
      }
      const targetSession = state.sessions.find((session) => session.id === entry.target_session_id) || null;
      return targetSession?.course_id === courseId && targetSession?.session_date === activeSessionDate;
    })
    .forEach((entry) => {
      const participant = state.participants.find((item) => item.id === entry.participant_id);
      if (!participant) {
        return;
      }
      if (rosterSeasonId && participant.season_id !== rosterSeasonId) {
        return;
      }
      if (excludedParticipantIds.has(participant.id)) {
        return;
      }
      if (!rosterIds.has(participant.id)) {
        roster.push(participant);
        rosterIds.add(participant.id);
      }
    });

  const trialRoster = state.trialRequests
    .filter((entry) => {
      if (entry.status === "konvertiert" || entry.status === "abgesagt") {
        return false;
      }
      return standaloneEntryMatchesCourseDate(entry, courseId, sessionId, activeSessionDate);
    })
    .map((entry) => {
      const linkedSession = getStandaloneEntrySession(entry);
      return {
        id: `trial-${entry.id}`,
        course_id: linkedSession?.course_id || entry.course_id,
        season_id: linkedSession?.season_id || null,
        season_booking_id: null,
        full_name: `${entry.full_name} (Probetraining)`,
        phone: entry.phone || "",
        email: entry.email || "",
        is_trial: true,
        trial_request_id: entry.id,
        trial_status: entry.status,
      };
    });

  trialRoster.forEach((participant) => {
    if (!rosterIds.has(participant.id)) {
      roster.push(participant);
      rosterIds.add(participant.id);
    }
  });

  const dropInRoster = state.dropInBookings
    .filter((entry) => {
      if (entry.status === "abgesagt") {
        return false;
      }
      return standaloneEntryMatchesCourseDate(entry, courseId, sessionId, activeSessionDate);
    })
    .map((entry) => {
      const linkedSession = getStandaloneEntrySession(entry);
      return {
        id: `dropin-${entry.id}`,
        course_id: linkedSession?.course_id || entry.course_id,
        season_id: linkedSession?.season_id || null,
        season_booking_id: null,
        full_name: `${entry.full_name} (${getSingleBookingLabel(entry)})`,
        booking_provider: entry.booking_provider || "dropin",
        phone: entry.phone || "",
        email: entry.email || "",
        is_dropin: true,
        drop_in_booking_id: entry.id,
        drop_in_status: entry.status,
      };
    });

  dropInRoster.forEach((participant) => {
    if (!rosterIds.has(participant.id)) {
      roster.push(participant);
      rosterIds.add(participant.id);
    }
  });

  const focusedStandalone = state.attendanceStandaloneFocus;
  if (focusedStandalone && !roster.some((participant) => {
    if (focusedStandalone.type === "trial") {
      return participant.trial_request_id === focusedStandalone.id;
    }
    if (focusedStandalone.type === "dropin") {
      return participant.drop_in_booking_id === focusedStandalone.id;
    }
    return false;
  })) {
    if (focusedStandalone.type === "trial") {
      const trial = state.trialRequests.find((entry) => entry.id === focusedStandalone.id) || null;
      const linkedSession = getStandaloneEntrySession(trial);
      const focusedCourseMatches = trial && (linkedSession?.course_id === courseId || trial.course_id === courseId);
      const focusedDateMatches = !activeSessionDate || !linkedSession || linkedSession.session_date === activeSessionDate;
      if (focusedCourseMatches && focusedDateMatches) {
        roster.push({
          id: `trial-${trial.id}`,
          course_id: linkedSession?.course_id || trial.course_id,
          season_id: linkedSession?.season_id || null,
          season_booking_id: null,
          full_name: `${trial.full_name} (Probetraining)`,
          phone: trial.phone || "",
          email: trial.email || "",
          is_trial: true,
          trial_request_id: trial.id,
          trial_status: trial.status,
        });
      }
    }

    if (focusedStandalone.type === "dropin") {
      const dropIn = state.dropInBookings.find((entry) => entry.id === focusedStandalone.id) || null;
      const linkedSession = getStandaloneEntrySession(dropIn);
      const focusedCourseMatches = dropIn && (linkedSession?.course_id === courseId || dropIn.course_id === courseId);
      const focusedDateMatches = !activeSessionDate || !linkedSession || linkedSession.session_date === activeSessionDate;
      if (focusedCourseMatches && focusedDateMatches) {
        roster.push({
          id: `dropin-${dropIn.id}`,
          course_id: linkedSession?.course_id || dropIn.course_id,
          season_id: linkedSession?.season_id || null,
          season_booking_id: null,
          full_name: `${dropIn.full_name} (${getSingleBookingLabel(dropIn)})`,
          booking_provider: dropIn.booking_provider || "dropin",
          phone: dropIn.phone || "",
          email: dropIn.email || "",
          is_dropin: true,
          drop_in_booking_id: dropIn.id,
          drop_in_status: dropIn.status,
        });
      }
    }
  }

  return roster.sort((left, right) => String(left.full_name || "").localeCompare(String(right.full_name || "")));
}

function getFilteredParticipants(courseId, sessionId = null) {
  const participants = getAttendanceParticipantsForCourse(courseId, sessionId);
  return participants.filter((participant) => {
    const matchesSearch = !state.participantSearch
      || String(participant.full_name || "").toLowerCase().includes(state.participantSearch)
      || String(participant.phone || "").toLowerCase().includes(state.participantSearch);
    return matchesSearch && (state.attendanceFilter !== "open" || getRosterAttendanceState(participant, sessionId) === "open");
  });
}

function setParticipantFilter(filter) {
  state.attendanceFilter = filter;
  renderParticipants();
}

function getRosterAttendanceState(participant, sessionId) {
  if (participant.is_trial) return participant.trial_status === "teilgenommen" ? "present" : "open";
  if (participant.is_dropin) return participant.drop_in_status === "teilgenommen" ? "present" : participant.drop_in_status === "abwesend" ? "absent" : "open";
  if (getBeatOutEntryForParticipantSession(participant.id, sessionId)) return "beatout";
  return getAttendanceStateFromRecord(getAttendanceRecordForSessionParticipant(sessionId, participant.id));
}

function getRosterCounts(participants, sessionId) {
  const counts = { present: 0, absent: 0, beatout: 0, open: 0, total: participants.length };
  participants.forEach((participant) => { counts[getRosterAttendanceState(participant, sessionId)] += 1; });
  return counts;
}

function getTodayScheduleSessions() {
  const now = getCurrentMinutes();
  return state.sessions.filter((session) => session.session_date === getToday()
    && state.courses.some((course) => course.id === session.course_id))
    .sort((a, b) => {
      const timeA = getTimeInMinutes(state.courses.find((course) => course.id === a.course_id)?.time);
      const timeB = getTimeInMinutes(state.courses.find((course) => course.id === b.course_id)?.time);
      return Number(timeA < now) - Number(timeB < now) || timeA - timeB;
    });
}

function renderTodaySchedule() {
  const schedule = document.querySelector("#todaySchedule");
  if (!schedule) return;
  const sessions = getTodayScheduleSessions();
  jumpToTodayBtn.textContent = sessions.length ? "Anwesenheit erfassen" : "Kurse ansehen";
  focusNextCourseBtn.classList.toggle("hidden", !sessions.length);
  if (!sessions.length) {
    schedule.innerHTML = '<div class="empty-state"><h3>Heute ist kein Training geplant.</h3><p>In der Kursübersicht findest du deine Kurse und weitere Termine.</p></div>';
    return;
  }
  schedule.innerHTML = sessions.map((session) => {
    const course = state.courses.find((entry) => entry.id === session.course_id);
    const counts = getRosterCounts(getAttendanceParticipantsForCourse(course.id, session.id), session.id);
    return `<article class="today-session"><div><p class="eyebrow">${escapeHtml(course.time ? `${course.time.slice(0, 5)} Uhr` : "Uhrzeit offen")} · ${escapeHtml(formatDateLabel(session.session_date))}</p><h3>${escapeHtml(course.name)}</h3><p class="stat-meta">${escapeHtml(course.location || "Ort noch offen")}</p><p class="today-session-progress">${counts.present} von ${counts.total} anwesend · ${counts.open} offen</p></div><button type="button" class="ghost" data-session-id="${escapeHtml(session.id)}" aria-label="Anwesenheit für ${escapeHtml(course.name)} öffnen">Anwesenheit öffnen</button></article>`;
  }).join("");
  schedule.querySelectorAll("[data-session-id]").forEach((button) => {
    button.addEventListener("click", () => openTodaySession(button.dataset.sessionId));
  });
}

function getTrainerChecklistWeight({ participant, isPresent, isAbsent, beatOutEntry, targetOverride }) {
  if (participant.is_trial) {
    return 1;
  }
  if (participant.is_dropin) {
    return isPresent ? 5 : 0;
  }
  if (targetOverride) {
    return isPresent ? 5 : isAbsent || beatOutEntry ? 4 : 1;
  }
  if (beatOutEntry) {
    return 4;
  }
  if (isAbsent) {
    return 4;
  }
  if (isPresent) {
    return 5;
  }
  return 0;
}

function getOpenTrialRequests() {
  return state.trialRequests
    .filter((trial) => ["angefragt", "gebucht"].includes(trial.status))
    .sort((left, right) => {
      const leftSession = left.attendance_session_id
        ? state.sessions.find((entry) => entry.id === left.attendance_session_id) || null
        : null;
      const rightSession = right.attendance_session_id
        ? state.sessions.find((entry) => entry.id === right.attendance_session_id) || null
        : null;
      const leftDate = leftSession?.session_date || String(left.created_at || "");
      const rightDate = rightSession?.session_date || String(right.created_at || "");
      return String(leftDate).localeCompare(String(rightDate));
    });
}

function getTrialPipelineMeta(trial) {
  const status = trial?.status || "angefragt";
  if (status === "angefragt") {
    return {
      label: "Anfrage offen",
      meta: "Termin bestätigen oder rückmelden",
      tone: "status-pill-info",
    };
  }
  if (status === "gebucht") {
    return {
      label: "Termin steht",
      meta: "am Termin erinnern",
      tone: "status-pill-info",
    };
  }
  if (status === "teilgenommen") {
    return {
      label: "Conversion offen",
      meta: "Nachfassen und in Teilnehmer übernehmen",
      tone: "status-pill-warn",
    };
  }
  if (status === "konvertiert") {
    return {
      label: "Konvertiert",
      meta: "bereits in Teilnehmer übernommen",
      tone: "status-pill-info",
    };
  }
  return {
    label: "Abgesagt",
      meta: "kein weiterer Schritt nötig",
    tone: "status-pill-critical",
  };
}

function getDropInPipelineMeta(dropIn) {
  if (dropIn?.status === "abwesend") return {label: "Abwesend", meta: "Kein teilgenommener Check-in", tone: "status-pill-warn"};
  const status = dropIn?.status || "gebucht";
  if (status === "gebucht") {
    return {
      label: "Einzelstunde gebucht",
      meta: "nur für diesen einen Termin aktiv",
      tone: "status-pill-info",
    };
  }
  if (status === "teilgenommen") {
    return {
      label: "Teilgenommen",
      meta: "Einzeltermin wurde wahrgenommen",
      tone: "status-pill-info",
    };
  }
  return {
    label: "Storniert",
    meta: "kein weiterer Schritt nötig",
    tone: "status-pill-critical",
  };
}

function formatTrialSessionLabel(trial) {
  const session = trial.attendance_session_id
    ? state.sessions.find((entry) => entry.id === trial.attendance_session_id) || null
    : null;
  const course = trial.course_id
    ? state.courses.find((entry) => entry.id === trial.course_id) || null
    : null;
  const season = session?.season_id
    ? state.seasons.find((entry) => entry.id === session.season_id) || null
    : null;
  const base = session
    ? `${formatDateLabel(session.session_date)} | ${course ? course.name : "Kein Kurs"}`
    : course
      ? course.name
      : "Kein Termin";
  return season ? `${base} | ${season.name}` : base;
}

function formatDropInSessionLabel(dropIn) {
  const session = dropIn.attendance_session_id
    ? state.sessions.find((entry) => entry.id === dropIn.attendance_session_id) || null
    : null;
  const course = dropIn.course_id
    ? state.courses.find((entry) => entry.id === dropIn.course_id) || null
    : null;
  const season = session?.season_id
    ? state.seasons.find((entry) => entry.id === session.season_id) || null
    : null;
  const base = session
    ? `${formatDateLabel(session.session_date)} | ${course ? course.name : "Kein Kurs"}`
    : course
      ? course.name
      : "Kein Termin";
  return season ? `${base} | ${season.name}` : base;
}

function getTrialSeasonSummaries(monthValue) {
  const grouped = new Map();
  state.trialRequests.forEach((trial) => {
    const session = trial.attendance_session_id
      ? state.sessions.find((entry) => entry.id === trial.attendance_session_id) || null
      : null;
    const referenceDate = session?.session_date || String(trial.created_at || "").slice(0, 10);
    if (!String(referenceDate).startsWith(monthValue)) {
      return;
    }
    const season = session?.season_id
      ? state.seasons.find((entry) => entry.id === session.season_id) || null
      : null;
    const key = season?.id || "no-season";
    if (!grouped.has(key)) {
      grouped.set(key, {
        label: season?.name || "Ohne Season",
        total: 0,
        converted: 0,
      });
    }
    const bucket = grouped.get(key);
    bucket.total += 1;
    if (trial.status === "konvertiert") {
      bucket.converted += 1;
    }
  });

  return Array.from(grouped.values())
    .map((entry) => ({
      ...entry,
      rate: entry.total ? Math.round((entry.converted / entry.total) * 100) : 0,
    }))
    .sort((left, right) => {
      if (right.rate !== left.rate) {
        return right.rate - left.rate;
      }
      return right.total - left.total;
    });
}

function getPreferredTrialSeasonId() {
  if (state.selectedSeasonId && state.seasons.some((entry) => entry.id === state.selectedSeasonId)) {
    return state.selectedSeasonId;
  }
  if (state.attendanceSeasonId && state.seasons.some((entry) => entry.id === state.attendanceSeasonId)) {
    return state.attendanceSeasonId;
  }
  return state.seasons.find((entry) => entry.status === "aktiv")?.id || null;
}

function getTrialSessionOptions(preferredSeasonId = null) {
  const upcomingSessions = getUpcomingTrialSessions();
  if (!preferredSeasonId) {
    return upcomingSessions;
  }

  const seasonIds = [preferredSeasonId];
  const preferredSeason = state.seasons.find((entry) => entry.id === preferredSeasonId) || null;
  const nextSeason = preferredSeason ? getNextSeasonForRenewal(preferredSeason) : null;
  if (nextSeason?.id && !seasonIds.includes(nextSeason.id)) {
    seasonIds.push(nextSeason.id);
  }

  const preferredSessions = upcomingSessions.filter((session) => seasonIds.includes(session.season_id));
  return preferredSessions.length ? preferredSessions : upcomingSessions;
}

function getUpcomingTrialSessions() {
  return state.sessions
    .filter((session) => session.session_date >= getToday() && isSessionAlignedWithCourse(session))
    .sort((left, right) => {
      const dateCompare = String(left.session_date).localeCompare(String(right.session_date));
      if (dateCompare !== 0) {
        return dateCompare;
      }
      return String(left.course_id || "").localeCompare(String(right.course_id || ""));
    });
}

function getAvailableStandaloneSessionTargets(currentSessionId, preferredSeasonId = null) {
  const upcomingSessions = getUpcomingTrialSessions().filter((session) => session.id !== currentSessionId);
  if (!preferredSeasonId) {
    return upcomingSessions;
  }

  const sameSeasonSessions = upcomingSessions.filter((session) => session.season_id === preferredSeasonId);
  return sameSeasonSessions.length ? sameSeasonSessions : upcomingSessions;
}

function getSessionsForCourse(courseId) {
  return state.sessions.filter((session) => session.course_id === courseId);
}

function isSessionAlignedWithCourse(session) {
  if (!session?.course_id || !session?.session_date) {
    return false;
  }

  const course = state.courses.find((entry) => entry.id === session.course_id);
  if (!course) {
    return false;
  }

  if (course.special_date) return session.session_date === course.special_date;

  const weekdayNumber = getWeekdayNumber(course.weekday);
  if (weekdayNumber === null) {
    return false;
  }

  const sessionDate = new Date(`${session.session_date}T00:00:00`);
  return sessionDate.getDay() === weekdayNumber;
}

function getSeasonSessions(seasonId) {
  const season = state.seasons.find((entry) => entry.id === seasonId);
  if (!season) {
    return [];
  }

  const merged = new Map();

  const regularSessions = state.sessions.filter((session) =>
    !state.courses.find((course) => course.id === session.course_id)?.special_date);

  regularSessions
    .filter((session) => session.season_id === seasonId && isSessionAlignedWithCourse(session))
    .forEach((session) => {
      merged.set(session.id, session);
    });

  regularSessions
    .filter((session) => {
      return session.session_date >= season.start_date
        && session.session_date <= season.end_date
        && isSessionAlignedWithCourse(session);
    })
    .forEach((session) => {
      if (!merged.has(session.id)) {
        merged.set(session.id, session);
      }
    });

  return Array.from(merged.values()).sort((left, right) => {
    const dateCompare = String(left.session_date).localeCompare(String(right.session_date));
    if (dateCompare !== 0) {
      return dateCompare;
    }
    return String(left.course_id || "").localeCompare(String(right.course_id || ""));
  });
}

function getSeasonSessionsForCourse(seasonId, courseId) {
  return getSeasonSessions(seasonId).filter((session) => session.course_id === courseId);
}

function getSeasonTrainingDates(seasonId) {
  return Array.from(new Set(getSeasonSessions(seasonId).map((session) => session.session_date))).sort();
}

function getPreferredAnalysisSeasonId() {
  return state.attendanceSeasonId
    || state.selectedSeasonId
    || state.seasons.find((season) => season.status === "aktiv")?.id
    || null;
}

function getDistinctSessionsByCourseDate(sessions, preferredSeasonId = null) {
  const deduped = new Map();

  sessions.forEach((session) => {
    if (!session?.course_id || !session?.session_date) {
      return;
    }

    const key = `${session.course_id}::${session.session_date}`;
    const existing = deduped.get(key) || null;
    if (!existing) {
      deduped.set(key, session);
      return;
    }

    const sessionScore = [
      session.season_id === preferredSeasonId ? 3 : 0,
      session.season_id ? 2 : 0,
      isSessionAlignedWithCourse(session) ? 1 : 0,
    ].reduce((sum, value) => sum + value, 0);
    const existingScore = [
      existing.season_id === preferredSeasonId ? 3 : 0,
      existing.season_id ? 2 : 0,
      isSessionAlignedWithCourse(existing) ? 1 : 0,
    ].reduce((sum, value) => sum + value, 0);

    if (sessionScore > existingScore) {
      deduped.set(key, session);
    }
  });

  return Array.from(deduped.values()).sort((left, right) => {
    const dateCompare = String(left.session_date || "").localeCompare(String(right.session_date || ""));
    if (dateCompare !== 0) {
      return dateCompare;
    }
    return String(left.course_id || "").localeCompare(String(right.course_id || ""));
  });
}

function getSessionsForMonth(monthValue) {
  const preferredSeasonId = getPreferredAnalysisSeasonId();
  if (preferredSeasonId) {
    const preferredSeasonSessions = getSeasonSessions(preferredSeasonId)
      .filter((session) => String(session.session_date).startsWith(monthValue));
    if (preferredSeasonSessions.length) {
      return getDistinctSessionsByCourseDate(preferredSeasonSessions, preferredSeasonId);
    }
  }

  return getDistinctSessionsByCourseDate(
    state.sessions.filter((session) => String(session.session_date).startsWith(monthValue)),
    preferredSeasonId,
  );
}

function getSessionForCourseAndDate(courseId, sessionDate) {
  const matchingSessions = state.sessions.filter((session) => {
    return session.course_id === courseId && session.session_date === sessionDate;
  });

  if (!matchingSessions.length) {
    return null;
  }

  const focusedSession = matchingSessions.find((session) => session.id === state.attendanceFocusedSessionId
    && (session.season_id || null) === (state.attendanceSeasonId || null));
  if (focusedSession) return focusedSession;

  if (matchingSessions.length === 1) {
    return matchingSessions[0];
  }

  const preferredSeasonId = state.attendanceSeasonId || state.selectedSeasonId || null;
  return [...matchingSessions].sort((left, right) => {
    const leftScore = [
      left.season_id === preferredSeasonId ? 4 : 0,
      isSessionAlignedWithCourse(left) ? 2 : 0,
      left.season_id ? 1 : 0,
    ].reduce((sum, value) => sum + value, 0);
    const rightScore = [
      right.season_id === preferredSeasonId ? 4 : 0,
      isSessionAlignedWithCourse(right) ? 2 : 0,
      right.season_id ? 1 : 0,
    ].reduce((sum, value) => sum + value, 0);

    if (leftScore !== rightScore) {
      return rightScore - leftScore;
    }

    return String(left.id || "").localeCompare(String(right.id || ""));
  })[0];
}

function getRecordsForSession(sessionId) {
  return state.records.filter((record) => record.session_id === sessionId);
}

function getBeatOutEntriesForSession(sessionId) {
  return state.beatOutEntries.filter((entry) => entry.session_id === sessionId);
}

function getBeatOutEntryForParticipantSession(participantId, sessionId) {
  if (!participantId || !sessionId) {
    return null;
  }

  return state.beatOutEntries.find((entry) => entry.participant_id === participantId && entry.session_id === sessionId) || null;
}

function getSessionOverrideForSource(participantId, sessionId) {
  if (!participantId || !sessionId) {
    return null;
  }

  return state.sessionOverrides.find((entry) => entry.participant_id === participantId && entry.source_session_id === sessionId) || null;
}

function getSessionOverrideForTarget(participantId, sessionId) {
  if (!participantId || !sessionId) {
    return null;
  }

  return state.sessionOverrides.find((entry) => entry.participant_id === participantId && entry.target_session_id === sessionId) || null;
}

function getSessionExclusionForParticipantSession(participantId, sessionId) {
  if (!participantId || !sessionId) {
    return null;
  }

  return state.sessionExclusions.find((entry) => entry.participant_id === participantId && entry.session_id === sessionId) || null;
}

function getSessionOverrideLabel(override) {
  if (!override) {
    return "";
  }

  const sourceSession = state.sessions.find((entry) => entry.id === override.source_session_id);
  const sourceCourse = sourceSession ? state.courses.find((entry) => entry.id === sourceSession.course_id) : null;
  if (!sourceSession || !sourceCourse) {
    return "Einzeltermin umgebucht";
  }

  return `Ersatz für ${sourceCourse.weekday} ${formatDateLabel(sourceSession.session_date)}`;
}

function normalizePhoneValue(phoneValue) {
  return String(phoneValue || "").replace(/[^\d+]/g, "").trim().toLowerCase();
}

function normalizePackageType(packageType) {
  return String(packageType || "").trim().toUpperCase().replace(/\s+/g, " ");
}

function getBeatOutLimitForPackage(packageType) {
  const normalizedPackageType = normalizePackageType(packageType);
  if (normalizedPackageType === "1X TRAIN") {
    return 1;
  }
  if (normalizedPackageType === "2X BEAT") {
    return 2;
  }
  if (normalizedPackageType === "3X REPEAT") {
    return 3;
  }
  return 0;
}

function getPackageTypeForDayCount(dayCount) {
  if (dayCount === 1) {
    return "1x TRAIN";
  }
  if (dayCount === 2) {
    return "2x BEAT";
  }
  if (dayCount === 3) {
    return "3x REPEAT";
  }
  return null;
}

function resolveBookingPackageType(bookingOrParticipant) {
  const directPackageType = String(bookingOrParticipant?.package_type || "").trim();
  if (getBeatOutLimitForPackage(directPackageType) > 0) {
    return directPackageType;
  }

  const selectedDays = Array.isArray(bookingOrParticipant?.selected_days)
    ? bookingOrParticipant.selected_days.filter(Boolean)
    : [];
  const dayCountPackage = getPackageTypeForDayCount(selectedDays.length);
  if (dayCountPackage) {
    return dayCountPackage;
  }

  const linkedBooking = bookingOrParticipant?.id
    ? state.seasonBookings.find((entry) => entry.id === bookingOrParticipant.id) || null
    : getParticipantSeasonBooking(bookingOrParticipant);
  const linkedPackageType = String(linkedBooking?.package_type || "").trim();
  if (getBeatOutLimitForPackage(linkedPackageType) > 0) {
    return linkedPackageType;
  }

  const linkedDays = Array.isArray(linkedBooking?.selected_days)
    ? linkedBooking.selected_days.filter(Boolean)
    : [];
  return getPackageTypeForDayCount(linkedDays.length) || directPackageType || "1x TRAIN";
}

function getBeatOutUsageForBooking(bookingId) {
  const booking = state.seasonBookings.find((entry) => entry.id === bookingId) || null;
  const relevantEntries = state.beatOutEntries.filter((entry) => {
    if (entry.season_booking_id !== bookingId) {
      return false;
    }
    if (!booking?.season_id) {
      return true;
    }
    const session = state.sessions.find((sessionEntry) => sessionEntry.id === entry.session_id) || null;
    return !session?.season_id || session.season_id === booking.season_id;
  });
  const used = new Set(relevantEntries.map((entry) => entry.session_id)).size;
  const limit = getBeatOutLimitForPackage(resolveBookingPackageType(booking));
  return {
    used,
    limit,
    remaining: Math.max(limit - used, 0),
  };
}

function getParticipantSeasonBooking(participant, options = {}) {
  if (!participant) {
    return null;
  }

  const { seasonId = null } = options;

  if (participant.season_booking_id) {
    const directBooking = state.seasonBookings.find((entry) => entry.id === participant.season_booking_id) || null;
    if (directBooking) {
      return directBooking;
    }
  }

  const participantKey = getPersonKey(participant);
  const matchingBookings = state.seasonBookings
    .filter((entry) => getPersonKey(entry) === participantKey)
    .sort((left, right) => {
      const leftSeason = state.seasons.find((season) => season.id === left.season_id) || null;
      const rightSeason = state.seasons.find((season) => season.id === right.season_id) || null;
      const leftAnchor = leftSeason?.end_date || leftSeason?.start_date || left.created_at || "";
      const rightAnchor = rightSeason?.end_date || rightSeason?.start_date || right.created_at || "";
      return String(rightAnchor).localeCompare(String(leftAnchor));
    });

  if (seasonId) {
    const seasonMatch = matchingBookings.find((entry) => entry.season_id === seasonId) || null;
    if (seasonMatch) {
      return seasonMatch;
    }
  }

  if (participant.season_id) {
    const seasonMatch = matchingBookings.find((entry) => entry.season_id === participant.season_id) || null;
    if (seasonMatch) {
      return seasonMatch;
    }
  }

  if (state.selectedSeasonId) {
    const selectedSeasonMatch = matchingBookings.find((entry) => entry.season_id === state.selectedSeasonId) || null;
    if (selectedSeasonMatch) {
      return selectedSeasonMatch;
    }
  }

  if (state.attendanceSeasonId) {
    const focusedSeasonMatch = matchingBookings.find((entry) => entry.season_id === state.attendanceSeasonId) || null;
    if (focusedSeasonMatch) {
      return focusedSeasonMatch;
    }
  }

  if (matchingBookings.length) {
    return matchingBookings[0];
  }

  const participantName = String(participant.full_name || "").trim().toLowerCase();
  const participantPhone = normalizePhoneValue(participant.phone);

  return state.seasonBookings.find((entry) => {
    if (seasonId && entry.season_id !== seasonId) {
      return false;
    }
    if (participant.season_id && entry.season_id !== participant.season_id) {
      return false;
    }
    if (String(entry.full_name || "").trim().toLowerCase() !== participantName) {
      return false;
    }
    if (!participantPhone) {
      return true;
    }
    return normalizePhoneValue(entry.phone) === participantPhone;
  }) || null;
}

function getPersonKey({ full_name: fullName, phone } = {}) {
  const normalizedPhone = normalizePhoneValue(phone);
  if (normalizedPhone) {
    return `phone:${normalizedPhone}`;
  }
  return `name:${String(fullName || "").trim().toLowerCase()}`;
}

function getLifetimeBeatOutCount(bookingOrParticipant) {
  const key = getPersonKey(bookingOrParticipant);
  const bookingIds = state.seasonBookings
    .filter((entry) => getPersonKey(entry) === key)
    .map((entry) => entry.id);

  return state.beatOutEntries.filter((entry) => bookingIds.includes(entry.season_booking_id)).length;
}

function getLifetimeRedeemedRewardCount(bookingOrParticipant) {
  const key = getPersonKey(bookingOrParticipant);
  return state.seasonBookings
    .filter((entry) => getPersonKey(entry) === key)
    .reduce((sum, entry) => sum + Math.max(Number(entry.free_seasons_redeemed || 0), 0), 0);
}

function getLifetimeSeasonBookingCount(bookingOrParticipant) {
  const key = getPersonKey(bookingOrParticipant);
  return state.seasonBookings.filter((entry) => getPersonKey(entry) === key && entry.counts_for_level_up !== false).length;
}

function getBeatOutRewardThresholdForPackage(packageType) {
  const normalizedPackageType = normalizePackageType(packageType);
  if (normalizedPackageType === "1X TRAIN") {
    return 4;
  }
  if (normalizedPackageType === "2X BEAT") {
    return 8;
  }
  if (normalizedPackageType === "3X REPEAT") {
    return 12;
  }
  return 4;
}

function getLevelUpStatus(bookingOrParticipant) {
  const totalPoints = getLifetimeSeasonBookingCount(bookingOrParticipant);
  const nextMilestone = totalPoints > 0
    ? Math.ceil((totalPoints + 1) / 5) * 5
    : 5;
  const remainingToNext = Math.max(nextMilestone - totalPoints, 0);
  const reachedMilestone = totalPoints > 0 && totalPoints % 5 === 0;
  return {
    totalPoints,
    nextMilestone,
    remainingToNext,
    reachedMilestone,
  };
}

function getFreeSeasonRewardStatus(bookingOrParticipant) {
  const total = getLifetimeBeatOutCount(bookingOrParticipant);
  const packageType = resolveBookingPackageType(bookingOrParticipant);
  const threshold = getBeatOutRewardThresholdForPackage(packageType);
  const achievedRewards = Math.floor(total / threshold);
  const redeemedRewards = getLifetimeRedeemedRewardCount(bookingOrParticipant);
  const availableRewards = Math.max(achievedRewards - redeemedRewards, 0);
  const nextMilestone = threshold * (achievedRewards + 1);
  const remainingToNext = Math.max(nextMilestone - total, 0);
  return {
    total,
    packageType,
    threshold,
    achievedRewards,
    redeemedRewards,
    availableRewards,
    nextMilestone,
    remainingToNext,
  };
}

function buildBeatOutOverviewCard(activeSeason, options = {}) {
  const {
    title = "BEAT-OUT & Gratis-Seasons",
    subtitle = "Wer viel gesammelt hat, kurz vor der nächsten Freistufe steht oder bereits eine Gratis-Season erreicht hat.",
    emptyText = "Noch keine BEAT-OUT-Dynamik in der aktiven Season.",
    maxItems = 5,
    includeRedeemAction = true,
    tableLayout = false,
  } = options;

  const activeBookings = state.seasonBookings.filter((booking) => booking.season_id === activeSeason.id);
  const entries = activeBookings
    .map((booking) => {
      const usage = getBeatOutUsageForBooking(booking.id);
      const reward = getFreeSeasonRewardStatus(booking);
      const levelUp = getLevelUpStatus(booking);
      return { booking, usage, reward, levelUp };
    })
    .filter((entry) => entry.usage.limit > 0)
    .sort((left, right) => {
      const rewardCompare = right.reward.availableRewards - left.reward.availableRewards;
      if (rewardCompare !== 0) {
        return rewardCompare;
      }
      if (right.levelUp.totalPoints !== left.levelUp.totalPoints) {
        return right.levelUp.totalPoints - left.levelUp.totalPoints;
      }
      if (left.reward.remainingToNext !== right.reward.remainingToNext) {
        return left.reward.remainingToNext - right.reward.remainingToNext;
      }
      return right.usage.used - left.usage.used;
    });

  const card = document.createElement("article");
  card.className = `stat-card dashboard-card ${entries.some((entry) => entry.reward.availableRewards > 0 || entry.reward.remainingToNext <= 1) ? "dashboard-card-warn" : "dashboard-card-ok"}`;
  card.innerHTML = `
    <h3>${escapeHtml(title)}</h3>
    <p class="stat-meta">${escapeHtml(subtitle)}</p>
  `;

  const visibleEntries = entries.slice(0, maxItems);

  if (tableLayout) {
    const tableWrap = document.createElement("div");
    tableWrap.className = "table-wrap beatout-table-wrap";

    if (!visibleEntries.length) {
      tableWrap.innerHTML = `<p class="stat-meta">${escapeHtml(emptyText)}</p>`;
      card.appendChild(tableWrap);
      return card;
    }

    const table = document.createElement("table");
    table.className = "beatout-table";
    table.innerHTML = `
      <thead>
        <tr>
          <th>Teilnehmer</th>
          <th>Paket</th>
          <th>Season</th>
          <th>Level-Up</th>
          <th>Gesamt</th>
          <th>Gratis-Seasons</th>
          <th>Aktion</th>
        </tr>
      </thead>
    `;
    const tbody = document.createElement("tbody");

    visibleEntries.forEach((entry) => {
      const nextRewardMeta = entry.reward.availableRewards > 0
        ? `${entry.reward.availableRewards} ${entry.booking.package_type} einlösbar`
        : `noch ${entry.reward.remainingToNext} bis ${entry.reward.nextMilestone}`;
      const levelUpMeta = entry.levelUp.reachedMilestone
        ? `Geschenk bei ${entry.levelUp.totalPoints}`
        : `noch ${entry.levelUp.remainingToNext} bis ${entry.levelUp.nextMilestone}`;

      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td>
          <strong>${escapeHtml(entry.booking.full_name)}</strong>
          <div class="stat-meta">${entry.reward.redeemedRewards} bereits eingelöst</div>
        </td>
        <td>${escapeHtml(entry.booking.package_type)}</td>
        <td>${entry.usage.used}/${entry.usage.limit}</td>
        <td>
          <strong>${entry.levelUp.totalPoints} Punkte</strong>
          <div class="stat-meta">${escapeHtml(levelUpMeta)}</div>
        </td>
        <td>${entry.reward.total} BEAT-OUTs</td>
        <td>${escapeHtml(nextRewardMeta)}</td>
        <td></td>
      `;

      const actionCell = tr.lastElementChild;
      const rowActions = document.createElement("div");
      rowActions.className = "mini-actions table-actions";

      const usagePill = document.createElement("span");
      usagePill.className = `status-pill ${entry.usage.used >= entry.usage.limit ? "status-pill-warn" : "status-pill-info"}`;
      usagePill.textContent = `Season ${entry.usage.used}/${entry.usage.limit}`;
      rowActions.appendChild(usagePill);

      if (entry.reward.availableRewards > 0) {
        const rewardPill = document.createElement("span");
        rewardPill.className = "status-pill status-pill-warn";
        rewardPill.textContent = `${entry.reward.availableRewards} Gratis`;
        rowActions.appendChild(rewardPill);

        if (includeRedeemAction) {
          const redeemBtn = document.createElement("button");
          redeemBtn.type = "button";
          redeemBtn.className = "ghost";
          redeemBtn.textContent = "Einlösen";
          redeemBtn.addEventListener("click", async () => {
            await redeemFreeSeasonForBooking(entry.booking);
          });
          rowActions.appendChild(redeemBtn);
        }
      }

      actionCell.appendChild(rowActions);
      tbody.appendChild(tr);
    });

    table.appendChild(tbody);
    tableWrap.appendChild(table);
    card.appendChild(tableWrap);
    return card;
  }

  const beatOutList = document.createElement("div");
  beatOutList.className = "stack";

  if (visibleEntries.length) {
    visibleEntries.forEach((entry) => {
      const nextRewardMeta = entry.reward.availableRewards > 0
        ? `${entry.reward.total} BEAT-OUTs gesamt | ${entry.reward.availableRewards} ${entry.booking.package_type} Gratis-Season${entry.reward.availableRewards > 1 ? "s" : ""} einlösbar`
        : `${entry.reward.total} BEAT-OUTs gesamt | noch ${entry.reward.remainingToNext} bis ${entry.reward.nextMilestone}`;
      const levelMeta = entry.levelUp.reachedMilestone
        ? `Level-Up ${entry.levelUp.totalPoints} erreicht | Geschenk fällig`
        : `Level-Up ${entry.levelUp.totalPoints} | noch ${entry.levelUp.remainingToNext} bis ${entry.levelUp.nextMilestone}`;

      const row = document.createElement("div");
      row.className = "list-row";
      row.innerHTML = `
        <div>
          <strong>${escapeHtml(entry.booking.full_name)}</strong>
          <div class="stat-meta">${escapeHtml(entry.booking.package_type)} | ${entry.usage.used}/${entry.usage.limit} BEAT-OUTs in dieser Season</div>
          <div class="stat-meta dashboard-detail-line">${escapeHtml(levelMeta)}</div>
          <div class="stat-meta dashboard-detail-line">${escapeHtml(nextRewardMeta)}</div>
          <div class="stat-meta dashboard-detail-line">${entry.reward.redeemedRewards} Gratis-Seasons bereits eingelöst</div>
        </div>
      `;

      const rowActions = document.createElement("div");
      rowActions.className = "mini-actions";

      const usagePill = document.createElement("span");
      usagePill.className = `status-pill ${entry.usage.used >= entry.usage.limit ? "status-pill-warn" : "status-pill-info"}`;
      usagePill.textContent = `Season ${entry.usage.used}/${entry.usage.limit}`;
      rowActions.appendChild(usagePill);

      if (entry.reward.availableRewards > 0) {
        const rewardPill = document.createElement("span");
        rewardPill.className = "status-pill status-pill-warn";
        rewardPill.textContent = `${entry.reward.availableRewards} Gratis`;
        rowActions.appendChild(rewardPill);

        if (includeRedeemAction) {
          const redeemBtn = document.createElement("button");
          redeemBtn.type = "button";
          redeemBtn.className = "ghost";
          redeemBtn.textContent = "Einlösen";
          redeemBtn.addEventListener("click", async () => {
            await redeemFreeSeasonForBooking(entry.booking);
          });
          rowActions.appendChild(redeemBtn);
        }
      } else if (entry.reward.nextMilestone) {
        const nextPill = document.createElement("span");
        nextPill.className = "status-pill status-pill-info";
        nextPill.textContent = `noch ${entry.reward.remainingToNext}`;
        rowActions.appendChild(nextPill);
      }

      row.appendChild(rowActions);
      beatOutList.appendChild(row);
    });
  } else {
    beatOutList.innerHTML = `<p class="stat-meta">${escapeHtml(emptyText)}</p>`;
  }

  card.appendChild(beatOutList);
  return card;
}

function getContactStatusMeta(status = "offen") {
  if (status === "kontaktiert") {
    return { label: "Kontaktiert", tone: "status-pill-info" };
  }
  if (status === "zugesagt") {
    return { label: "Zugesagt", tone: "status-pill-warn" };
  }
  if (status === "pausiert") {
    return { label: "Pausiert", tone: "status-pill-critical" };
  }
  return { label: "Offen", tone: "status-pill-info" };
}

function getNextContactStatus(currentStatus = "offen") {
  const order = ["offen", "kontaktiert", "zugesagt", "pausiert"];
  const index = order.indexOf(currentStatus);
  return order[(index + 1) % order.length] || "offen";
}

function getVisibleSeasonBookings() {
  return state.seasonBookings;
}

function getFilteredBookingGroups(bookings) {
  const searchNeedle = String(state.bookingSearch || "").trim().toLowerCase();
  const renewalFilter = state.bookingRenewalFilter || "all";
  const packageFilter = state.bookingPackageFilter || "all";

  return groupSeasonBookingsByContact(bookings).filter((group) => {
    const latestBooking = group.bookings[0];
    const phone = String(group.phone || latestBooking?.phone || "");
    const matchesSearch = !searchNeedle
      || String(group.fullName || "").toLowerCase().includes(searchNeedle)
      || phone.toLowerCase().includes(searchNeedle);

    if (!matchesSearch) {
      return false;
    }

    if (renewalFilter === "open" && !isRenewalMissingForBookingGroup(group)) {
      return false;
    }

    if (renewalFilter === "done" && isRenewalMissingForBookingGroup(group)) {
      return false;
    }

    if (packageFilter !== "all" && !group.bookings.some((booking) => booking.package_type === packageFilter)) {
      return false;
    }

    return true;
  });
}

function sortBookingGroups(groups) {
  const sortMode = state.bookingSort || "name_asc";
  const sorted = [...groups];

  sorted.sort((left, right) => {
    const leftLatest = left.bookings[0];
    const rightLatest = right.bookings[0];
    const leftLevel = getLevelUpStatus(leftLatest)?.totalPoints || 0;
    const rightLevel = getLevelUpStatus(rightLatest)?.totalPoints || 0;
    const leftBeatOuts = left.bookings.reduce((sum, booking) => sum + getBeatOutUsageForBooking(booking.id).used, 0);
    const rightBeatOuts = right.bookings.reduce((sum, booking) => sum + getBeatOutUsageForBooking(booking.id).used, 0);
    const leftRewards = getFreeSeasonRewardStatus(leftLatest)?.availableRewards || 0;
    const rightRewards = getFreeSeasonRewardStatus(rightLatest)?.availableRewards || 0;
    const leftRenewalOpen = isRenewalMissingForBookingGroup(left) ? 1 : 0;
    const rightRenewalOpen = isRenewalMissingForBookingGroup(right) ? 1 : 0;

    if (sortMode === "level_desc") {
      return rightLevel - leftLevel || String(left.fullName || "").localeCompare(String(right.fullName || ""));
    }

    if (sortMode === "beatouts_desc") {
      return rightBeatOuts - leftBeatOuts || String(left.fullName || "").localeCompare(String(right.fullName || ""));
    }

    if (sortMode === "rewards_desc") {
      return rightRewards - leftRewards || String(left.fullName || "").localeCompare(String(right.fullName || ""));
    }

    if (sortMode === "renewal_open_first") {
      return rightRenewalOpen - leftRenewalOpen || String(left.fullName || "").localeCompare(String(right.fullName || ""));
    }

    return String(left.fullName || "").localeCompare(String(right.fullName || ""), "de");
  });

  return sorted;
}

function updateBookingTableActiveInfo() {
  if (!bookingTableActiveInfo) {
    return;
  }

  const sortLabels = {
    name_asc: "Name A-Z",
    level_desc: "Level-Up absteigend",
    beatouts_desc: "BEAT-OUTs absteigend",
    rewards_desc: "Gratis-Seasons absteigend",
    renewal_open_first: "Verlängerung offen zuerst",
  };

  const chips = [
    `<span class="course-status-pill course-status-pill-info">Sortierung: ${escapeHtml(sortLabels[state.bookingSort] || "Name A-Z")}</span>`,
  ];

  if (state.bookingRenewalFilter === "open") {
    chips.push('<span class="course-status-pill course-status-pill-warn">Filter: offene Verlängerungen</span>');
  } else if (state.bookingRenewalFilter === "done") {
    chips.push('<span class="course-status-pill">Filter: Verlängerung vorhanden</span>');
  }

  if (state.bookingPackageFilter !== "all") {
    chips.push(`<span class="course-status-pill">${escapeHtml(state.bookingPackageFilter)}</span>`);
  }

  if (String(state.bookingSearch || "").trim()) {
    chips.push(`<span class="course-status-pill">Suche: ${escapeHtml(String(state.bookingSearch || "").trim())}</span>`);
  }

  bookingTableActiveInfo.innerHTML = chips.join("");
}

function groupSeasonBookingsByContact(bookings) {
  const groups = new Map();

  bookings.forEach((booking) => {
    const key = `${String(booking.full_name || "").trim().toLowerCase()}::${String(booking.phone || "").trim()}`;
    if (!groups.has(key)) {
      groups.set(key, {
        key,
        fullName: booking.full_name || "Ohne Namen",
        phone: booking.phone || "",
        bookings: [],
      });
    }
    groups.get(key).bookings.push(booking);
  });

  return Array.from(groups.values())
    .map((group) => ({
      ...group,
      bookings: group.bookings.sort((left, right) => {
        const leftSeason = state.seasons.find((entry) => entry.id === left.season_id);
        const rightSeason = state.seasons.find((entry) => entry.id === right.season_id);
        const leftDate = leftSeason?.start_date || left.start_date || left.created_at || "";
        const rightDate = rightSeason?.start_date || right.start_date || right.created_at || "";
        return String(rightDate).localeCompare(String(leftDate));
      }),
    }))
    .sort((left, right) => left.fullName.localeCompare(right.fullName, "de"));
}

function isRenewalMissingForBookingGroup(group) {
  if (!group?.bookings?.length) {
    return false;
  }

  const orderedBookings = group.bookings;
  const selectedSeason = state.seasons.find((entry) => entry.id === state.selectedSeasonId);
  const referenceBooking = selectedSeason
    ? orderedBookings.find((booking) => booking.season_id === selectedSeason.id) || orderedBookings[0]
    : orderedBookings[0];

  const referenceSeason = state.seasons.find((entry) => entry.id === referenceBooking?.season_id);
  if (!referenceSeason) {
    return orderedBookings.length < 2;
  }

  return !orderedBookings.some((booking) => {
    if (booking.id === referenceBooking.id) {
      return false;
    }
    const season = state.seasons.find((entry) => entry.id === booking.season_id);
    const seasonStart = season?.start_date || booking.start_date || booking.created_at || "";
    const referenceStart = referenceSeason.start_date || referenceBooking.start_date || referenceBooking.created_at || "";
    return String(seasonStart).localeCompare(String(referenceStart)) > 0;
  });
}

function getVisibleSeasons() {
  if (state.seasonFilter === "all") {
    return state.seasons;
  }

  return state.seasons.filter((season) => season.status === state.seasonFilter);
}

function getNextSeasonForRenewal(season) {
  if (!season) {
    return null;
  }

  const seasonEnd = new Date(`${season.end_date}T00:00:00`).getTime();
  return state.seasons
    .filter((entry) => entry.id !== season.id)
    .map((entry) => ({
      ...entry,
      startTime: new Date(`${entry.start_date}T00:00:00`).getTime(),
    }))
    .filter((entry) => entry.startTime >= seasonEnd)
    .sort((left, right) => left.startTime - right.startTime)[0] || null;
}

function getRenewalCandidates(seasonId) {
  const bookings = state.seasonBookings.filter((entry) => entry.season_id === seasonId);
  return bookings
    .map((booking) => {
      const participant = state.participants.find((entry) => entry.season_booking_id === booking.id) || null;
      const rate = participant ? getParticipantSeasonAttendanceRate(participant, seasonId) : 0;
      return {
        ...booking,
        participantId: participant?.id || null,
        rate,
      };
    })
    .filter((entry) => entry.rate < 60)
    .sort((left, right) => left.rate - right.rate);
}

function getRecoverySeverity(rate) {
  return rate <= 30 ? "critical" : "warn";
}

function getParticipantRecentHistory(participantId, limit = 6) {
  return state.records
    .filter((record) => record.participant_id === participantId)
    .map((record) => {
      const session = state.sessions.find((entry) => entry.id === record.session_id);
      const course = session ? state.courses.find((entry) => entry.id === session.course_id) : null;
      const beatOutEntry = getBeatOutEntryForParticipantSession(participantId, record.session_id);
      return {
        date: session?.session_date || "",
        courseName: course?.name || "Unbekannter Kurs",
        present: Boolean(record.present),
        beatOut: Boolean(beatOutEntry),
      };
    })
    .filter((entry) => entry.date)
    .sort((left, right) => right.date.localeCompare(left.date))
    .slice(0, limit);
}

function getTrainerName(trainerId) {
  const directProfileName = state.trainers.find((trainer) => trainer.user_id === trainerId)?.full_name;
  if (directProfileName) {
    return directProfileName;
  }

  const linkedDirectoryName = state.trainerDirectory.find((entry) => entry.linked_user_id === trainerId)?.full_name;
  if (linkedDirectoryName) {
    return linkedDirectoryName;
  }

  if (trainerId === state.session?.user?.id && state.profile?.full_name) {
    return state.profile.full_name;
  }

  return "Nicht zugewiesen";
}

function getTrainerDirectoryName(directoryId) {
  return state.trainerDirectory.find((entry) => entry.id === directoryId)?.full_name || "Nicht zugewiesen";
}

function getCourseTrainerName(course) {
  if (!course) {
    return "Nicht zugewiesen";
  }

  if (course.trainer_id) {
    return getTrainerName(course.trainer_id);
  }

  if (course.trainer_directory_id) {
    return getTrainerDirectoryName(course.trainer_directory_id);
  }

  return "Nicht zugewiesen";
}

function getCourseTrainerKey(course) {
  if (!course) {
    return null;
  }

  if (course.trainer_id) {
    return `auth:${course.trainer_id}`;
  }

  if (course.trainer_directory_id) {
    return `directory:${course.trainer_directory_id}`;
  }

  return null;
}

function getLatestInviteForTrainer(entry) {
  if (!entry) {
    return null;
  }

  const normalizedEmail = String(entry.email || "").trim().toLowerCase();
  return state.invites.find((invite) => {
    const inviteEmail = String(invite.invited_email || "").trim().toLowerCase();
    return invite.trainer_directory_id === entry.id
      || (normalizedEmail && inviteEmail === normalizedEmail);
  }) || null;
}

function openTrainerInviteEmailDraft(entry, invite) {
  if (!entry?.email || !invite?.code) {
    notify("Für diesen Trainer ist aktuell keine Einladung mit Link verfügbar.", true);
    return;
  }

  const trainerName = String(entry.full_name || "").trim();
  const inviteLink = buildInviteLink(invite.code);
  const subject = encodeURIComponent("Dein BEATFIELD Trainerzugang");
  const body = encodeURIComponent([
    trainerName ? `Hallo ${trainerName},` : "Hallo,",
    "",
    "dein Trainerzugang für BEATFIELD wurde vorbereitet.",
    "",
    "Nutze bitte diesen Einladungslink, um deinen Zugang abzuschliessen:",
    inviteLink,
    "",
    `Falls du den Code lieber manuell eingeben möchtest: ${invite.code}`,
    "",
    "Bis gleich bei BEATFIELD.",
  ].join("\n"));
  const recipient = encodeURIComponent(String(entry.email).trim());

  window.location.href = `mailto:${recipient}?subject=${subject}&body=${body}`;
  notify(`E-Mail für ${entry.email} wurde vorbereitet.`);
}

function getTrainerAccessState(entry) {
  if (!entry) {
    return { label: "Unbekannt" };
  }

  if (entry.linked_user_id) {
    return { label: "Registriert" };
  }

  const latestInvite = getLatestInviteForTrainer(entry);
  if (latestInvite?.active) {
    return {
      label: `Einladung offen (${latestInvite.code})`,
    };
  }

  if (entry.email) {
    return { label: "Noch kein Zugang vorbereitet" };
  }

  return { label: "Manuell ohne E-Mail" };
}

function getSelectedMonth() {
    return monthPicker.value || getCurrentMonth();
  }

function getEffectiveAttendanceDate() {
  syncAttendanceDateWithSeasonSessions();
  return attendanceDate?.value || getToday();
}

function getSelectedMonthLabel() {
  const [year, month] = getSelectedMonth().split("-");
  const date = new Date(Number(year), Number(month) - 1, 1);
  return date.toLocaleDateString("de-DE", { month: "long", year: "numeric" });
}

function getTopParticipantName(options = {}) {
  const ranked = getAnalysisParticipantEntries(options)
    .map((entry) => ({
      name: entry.name,
      rate: entry.rate,
    }))
    .sort((left, right) => right.rate - left.rate);

  return ranked[0] ? `${ranked[0].name} (${ranked[0].rate}%)` : "Noch keine Daten";
}

function getLowAttendanceParticipants(options = {}) {
  return getAnalysisParticipantEntries(options).filter((entry) => entry.rate < 60);
}

function getUpcomingCourseDates(course, count) {
  if (course.special_date) return count > 0 && course.special_date >= getToday() ? [course.special_date] : [];
  const targetWeekday = getWeekdayNumber(course.weekday);
  if (targetWeekday === null) {
    return [];
  }

  const results = [];
  const cursor = new Date();
  cursor.setHours(0, 0, 0, 0);

  while (results.length < count) {
    if (cursor.getDay() === targetWeekday) {
      results.push(formatDateValue(cursor));
    }
    cursor.setDate(cursor.getDate() + 1);
  }

  return results;
}

function getMonthCourseDates(course, monthValue) {
  if (course.special_date) return course.special_date.startsWith(monthValue + "-") ? [course.special_date] : [];
  const targetWeekday = getWeekdayNumber(course.weekday);
  if (targetWeekday === null) {
    return [];
  }

  const [year, month] = monthValue.split("-").map(Number);
  const cursor = new Date(year, month - 1, 1);
  const results = [];

  while (cursor.getMonth() === month - 1) {
    if (cursor.getDay() === targetWeekday) {
      results.push(formatDateValue(cursor));
    }
    cursor.setDate(cursor.getDate() + 1);
  }

  return results;
}

function getWeekdayNumber(label) {
  const normalizedLabel = normalizeWeekdayLabel(label);
  const map = {
    Sonntag: 0,
    Montag: 1,
    Dienstag: 2,
    Mittwoch: 3,
    Donnerstag: 4,
    Freitag: 5,
    Samstag: 6,
  };
  return Object.prototype.hasOwnProperty.call(map, normalizedLabel) ? map[normalizedLabel] : null;
}

function formatDateValue(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatDateLabel(dateValue) {
  const date = new Date(`${dateValue}T00:00:00`);
  return date.toLocaleDateString("de-DE", {
    weekday: "long",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

function formatCompactDateLabel(dateValue) {
  const date = new Date(`${dateValue}T00:00:00`);
  return date.toLocaleDateString("de-DE", {
    day: "2-digit",
    month: "2-digit",
  });
}

function getTopCourseByAttendance(options = {}) {
  const ranked = state.courses
    .map((course) => ({
      name: course.name,
      rate: getCourseAttendanceAverage(course.id, options),
    }))
    .filter((course) => course.rate !== null)
    .sort((left, right) => right.rate - left.rate);

  return ranked[0] || null;
}

function getWeakestCourseByAttendance(options = {}) {
  const ranked = state.courses
    .map((course) => ({
      name: course.name,
      rate: getCourseAttendanceAverage(course.id, options),
    }))
    .filter((course) => course.rate !== null)
    .sort((left, right) => left.rate - right.rate);

  return ranked[0] || null;
}

function getTopTrainerByAttendance(options = {}) {
  const ranked = getTrainerSummaries()
    .map((trainer) => {
      const trainerCourses = state.courses.filter((course) => getCourseTrainerKey(course) === trainer.key);
      if (!trainerCourses.length) {
        return null;
      }

      const averages = trainerCourses
        .map((course) => getCourseAttendanceAverage(course.id, options))
        .filter((value) => value !== null);

      if (!averages.length) {
        return null;
      }

      return {
        name: trainer.name,
        rate: Math.round(averages.reduce((sum, value) => sum + value, 0) / averages.length),
      };
    })
    .filter(Boolean)
    .sort((left, right) => right.rate - left.rate);

  return ranked[0] || null;
}

function getBusiestWeekday(options = {}) {
  const { monthValue = null } = options;
  const counts = state.courses.reduce((accumulator, course) => {
    const key = course.weekday || "Unbekannt";
    accumulator[key] ||= 0;
    accumulator[key] += monthValue
      ? getSessionsForMonth(monthValue).filter((session) => session.course_id === course.id).length
      : getSessionsForCourse(course.id).length;
    return accumulator;
  }, {});

  const ranked = Object.entries(counts)
    .map(([label, sessions]) => ({ label, sessions }))
    .sort((left, right) => right.sessions - left.sessions);

  return ranked[0] || null;
}

function getCourseAttendanceAverage(courseId, options = {}) {
  return getCourseAttendanceAggregate(courseId, options).rate;
}

function getNextCourseForToday() {
  const todayWeekday = normalizeWeekdayLabel(new Date().toLocaleDateString("de-DE", { weekday: "long" }));
  const todayCourses = state.courses
    .filter((course) => normalizeWeekdayLabel(course.weekday) === todayWeekday && (!course.special_date || course.special_date === getToday()))
    .sort((left, right) => String(left.time || "").localeCompare(String(right.time || "")));

  if (!todayCourses.length) {
    return null;
  }

  const nowMinutes = getCurrentMinutes();
  return todayCourses.find((course) => getTimeInMinutes(course.time) >= nowMinutes) || todayCourses[0];
}

function getTodaySessionTarget() {
  const today = getToday();
  const todaySessions = state.sessions
    .filter((session) => session.session_date === today)
    .sort((left, right) => {
      const leftCourse = state.courses.find((course) => course.id === left.course_id);
      const rightCourse = state.courses.find((course) => course.id === right.course_id);
      return String(leftCourse?.time || "").localeCompare(String(rightCourse?.time || ""));
    });

  if (!todaySessions.length) {
    return null;
  }

  const nowMinutes = getCurrentMinutes();
  return todaySessions.find((session) => {
    const course = state.courses.find((entry) => entry.id === session.course_id);
    return getTimeInMinutes(course?.time) >= nowMinutes;
  }) || todaySessions[0];
}

function getUpcomingSessionForCourse(courseId) {
  const today = getToday();
  const upcomingSessions = state.sessions
    .filter((session) => session.course_id === courseId)
    .sort((left, right) => String(left.session_date || "").localeCompare(String(right.session_date || "")));

  return upcomingSessions.find((session) => String(session.session_date || "") >= today) || upcomingSessions[0] || null;
}

function getCourseStatusSnapshot(course) {
  const session = getUpcomingSessionForCourse(course.id);
  const participants = getAttendanceParticipantsForCourse(course.id, session?.id);
  const records = getRecordsForSession(session?.id);
  const presentCount = participants.filter((participant) => {
    if (participant.is_trial) {
      return participant.trial_status === "teilgenommen";
    }
    if (participant.is_dropin) {
      return participant.drop_in_status === "teilgenommen";
    }
    return records.some((record) => record.participant_id === participant.id && record.present);
  }).length;
  const absentCount = participants.filter((participant) => {
    if (participant.is_trial || participant.is_dropin) {
      return false;
    }
    const record = records.find((entry) => entry.participant_id === participant.id);
    return Boolean(record) && !record.present && !getBeatOutEntryForParticipantSession(participant.id, session?.id);
  }).length;
  const beatOutCount = participants.filter((participant) => getBeatOutEntryForParticipantSession(participant.id, session?.id)).length;
  const trialCount = participants.filter((participant) => participant.is_trial).length;
  const dropInCount = participants.filter((participant) => participant.is_dropin).length;
  const overrideCount = participants.filter((participant) => getSessionOverrideForTarget(participant.id, session?.id)).length;
  const openCount = Math.max(participants.length - presentCount - beatOutCount - absentCount, 0);

  return {
    session,
    participants,
    presentCount,
    absentCount,
    beatOutCount,
    trialCount,
    dropInCount,
    overrideCount,
    openCount,
  };
}

function getTrainerTodayTaskRows() {
  const today = getToday();
  const todaySessions = state.sessions
    .filter((session) => session.session_date === today)
    .sort((left, right) => String(left.course_id || "").localeCompare(String(right.course_id || "")));
  const tasks = [];

  todaySessions.forEach((session) => {
    const course = state.courses.find((entry) => entry.id === session.course_id);
    if (!course) {
      return;
    }

    const participants = getAttendanceParticipantsForCourse(course.id, session.id);
    const records = getRecordsForSession(session.id);
    const presentCount = participants.filter((participant) => {
        if (participant.is_trial) {
          return participant.trial_status === "teilgenommen";
        }
        if (participant.is_dropin) {
          return participant.drop_in_status === "teilgenommen";
        }
        return records.some((record) => record.participant_id === participant.id && record.present);
      }).length;
    const absentCount = participants.filter((participant) => {
      if (participant.is_trial || participant.is_dropin) {
        return false;
      }
      const record = records.find((entry) => entry.participant_id === participant.id);
      return Boolean(record) && !record.present && !getBeatOutEntryForParticipantSession(participant.id, session.id);
    }).length;
    const beatOutCount = participants.filter((participant) => getBeatOutEntryForParticipantSession(participant.id, session.id)).length;
    const openCount = Math.max(participants.length - presentCount - beatOutCount - absentCount, 0);
    const trialCount = participants.filter((participant) => participant.is_trial).length;
    const dropInCount = participants.filter((participant) => participant.is_dropin).length;
    const overrideCount = participants.filter((participant) => getSessionOverrideForTarget(participant.id, session.id)).length;

    tasks.push({
      session,
      course,
      title: course.name,
      meta: `${course.time ? `${course.time} Uhr` : "heute"} | ${participants.length} Teilnehmende`,
      detail: [
        openCount ? `${openCount} offen` : null,
        trialCount ? `${trialCount} Probetraining` : null,
        dropInCount ? `${dropInCount} Einzelbuchungen` : null,
        overrideCount ? `${overrideCount} Umbuchung` : null,
      ].filter(Boolean).join(" | ") || "Alles im Blick",
      tone: openCount > 0 ? "warn" : "ok",
      action: () => {
        state.selectedCourseId = course.id;
        if (attendanceDate) {
          attendanceDate.value = session.session_date;
        }
        state.activeSection = "#attendancePanel";
        render();
      },
    });
  });

  getOpenTrialRequests()
    .filter((trial) => {
      const session = trial.attendance_session_id
        ? state.sessions.find((entry) => entry.id === trial.attendance_session_id) || null
        : null;
      return session?.session_date === today;
    })
    .forEach((trial) => {
      const session = trial.attendance_session_id
        ? state.sessions.find((entry) => entry.id === trial.attendance_session_id) || null
        : null;
      const course = session ? state.courses.find((entry) => entry.id === session.course_id) || null : null;
      if (!session || !course) {
        return;
      }
      tasks.push({
        session,
        course,
        title: `${trial.full_name} | Probetraining`,
        meta: `${course.name} | ${course.time ? `${course.time} Uhr` : formatDateLabel(session.session_date)}`,
        detail: "Probeteilnehmer heute im Termin",
        tone: "info",
        action: () => openTrialInAttendance(trial),
      });
    });

  return tasks;
}

function isAdmin() {
  return state.profile?.role === "admin";
}

function canEditCourse(course) {
  const trainerId = course.trainer_id || state.trainerDirectory.find(entry => entry.id === course.trainer_directory_id)?.linked_user_id;
  return Boolean(state.session && state.profile && (isAdmin() || trainerId === state.session.user.id));
}

function resetProtectedState() {
  state.profile = null;
  state.courses = [];
  state.seasons = [];
  state.seasonBookings = [];
  state.trainers = [];
  state.trainerDirectory = [];
  state.invites = [];
  state.participants = [];
  state.trialRequests = [];
  state.dropInBookings = [];
  state.sessions = [];
  state.records = [];
  state.beatOutEntries = [];
  state.selectedCourseId = null;
    state.selectedSeasonId = null;
    state.attendanceSeasonId = null;
    state.selectedParticipantId = null;
    state.participantSearch = "";
    closeParticipantProfileModal();
  }

function toggleMobileNav() {
  const isOpen = appNav.classList.toggle("is-open");
  navToggleBtn.setAttribute("aria-expanded", String(isOpen));
  saveNavigationState();
}

function saveNavigationState() {
  navPreferences.menuOpen = appNav.classList.contains('is-open');
  navGroups.filter(group => !group.classList.contains('hidden') && group.dataset.navStateRestored).forEach(group => {
    navPreferences.groups[group.dataset.navGroup] = group.open;
  });
  writeNavigationPreferences(navStorage, navPreferences);
}

function closeCompactNavigation() {
  if (!isCompactViewport()) return;
  appNav.classList.remove('is-open');
  navToggleBtn?.setAttribute('aria-expanded', 'false');
  saveNavigationState();
}

function isCompactViewport() {
  return window.matchMedia("(max-width: 860px)").matches;
}

async function handleConnectivityChange() {
  state.isOffline = !navigator.onLine;
  if (!state.isOffline && state.session) {
    await flushOfflineQueue();
    await loadProtectedData();
  }
  render();
}

function scrollToSection(selector) {
  setActiveSection(selector);
  closeCompactNavigation();
}

function updateActiveNavLink() {
  navLinks.forEach((link) => {
    link.classList.toggle("is-active", link.getAttribute("href") === state.activeSection);
  });
  navGroups.forEach((group) => {
    const hasActiveLink = Array.from(group.querySelectorAll(".nav-submenu a")).some((link) => link.classList.contains("is-active"));
    group.classList.toggle("is-current", hasActiveLink);
  });
}

function updateNavigationVisibility(availableSections) {
  navLinks.forEach((link) => {
    const isVisible = availableSections.includes(link.getAttribute("href"));
    link.classList.toggle("hidden", !isVisible);
  });

  navGroups.forEach((group) => {
    const visibleLinks = Array.from(group.querySelectorAll(".nav-submenu a")).filter((link) => !link.classList.contains("hidden"));
    group.classList.toggle("hidden", visibleLinks.length === 0);
    if (!visibleLinks.length) {
      group.open = false;
    } else if (!group.dataset.navStateRestored) {
      group.open = navPreferences.groups[group.dataset.navGroup] === true;
      group.dataset.navStateRestored = 'true';
    }
  });
}

function setActiveSection(sectionId) {
  if (!sectionId) {
    return;
  }

  state.activeSection = sectionId;
  render();
  mainGrid?.scrollIntoView({ behavior: "smooth", block: "start" });
}

function getAvailableSections({ connected, loggedIn, appUnlocked }) {
  const sections = [];

  if (!connected || !loggedIn) {
    sections.push("#authPanel");
  }

  if (loggedIn) {
    sections.push("#sessionPanel");
  }

  if (loggedIn && isAdmin()) {
    sections.push("#adminPanel", "#coursePanel", "#seasonPanel", "#bookingPanel", "#wixPanel");
  }

  if (appUnlocked) {
    sections.push('#eventPanel');
    sections.push('#capacityPanel');
    if (isAdmin()) {
      sections.push(
        "#todayPanel",
        "#trialsPanel",
        "#campusPanel",
        "#timerPanel",
    "#workoutBuilderPanel",
        "#exercisePanel",
        "#finisherPanel",
        "#warmupPanel",
        "#musicPanel",
        "#specialsPanel",
        "#courseListPanel",
        "#attendancePanel",
        "#monthlyPanel",
        "#statsPanel",
        "#businessPanel",
        "#beatoutPanel",
        "#reportsPanel",
      );
    } else {
      sections.push(
        "#todayPanel",
        "#trialsPanel",
        "#campusPanel",
        "#timerPanel",
        "#workoutBuilderPanel",
        "#exercisePanel",
        "#finisherPanel",
        "#warmupPanel",
        "#musicPanel",
        "#specialsPanel",
        "#courseListPanel",
        "#attendancePanel",
      );
    }
  }

  return sections;
}

function getNavigationSections(availableSections, { connected, loggedIn, appUnlocked }) {
  if (!connected || !loggedIn || !appUnlocked || isAdmin()) {
    return availableSections;
  }

  return availableSections.filter((sectionId) => [
    '#eventPanel',
    '#capacityPanel',
    "#sessionPanel",
    "#todayPanel",
    "#campusPanel",
    "#timerPanel",
        "#workoutBuilderPanel",
    "#exercisePanel",
    "#finisherPanel",
    "#warmupPanel",
    "#musicPanel",
    "#specialsPanel",
    "#courseListPanel",
    "#attendancePanel",
    "#trialsPanel",
  ].includes(sectionId));
}

function ensureActiveSection(availableSections, { connected, loggedIn, appUnlocked }) {
  if (state.activeSection && availableSections.includes(state.activeSection)) {
    return;
  }

  if (!connected || !loggedIn) {
    state.activeSection = "#authPanel";
    return;
  }

  if (appUnlocked) {
    state.activeSection = availableSections.includes("#todayPanel") ? "#todayPanel" : availableSections[0] || null;
    return;
  }

  if (isAdmin()) {
    state.activeSection = availableSections.includes("#seasonPanel") ? "#seasonPanel" : availableSections[0] || null;
    return;
  }

  if (appUnlocked) {
    state.activeSection = availableSections.includes("#todayPanel") ? "#todayPanel" : availableSections[0] || null;
    return;
  }

  state.activeSection = availableSections[0] || null;
}

async function saveAttendanceState(courseId, participantId, sessionDate, nextState) {
  const existingSession = getSessionForCourseAndDate(courseId, sessionDate);
  const persistedSession = existingSession && !String(existingSession.id || "").startsWith("offline:")
    ? existingSession
    : null;
  if (nextState === "open" && !persistedSession) {
    return true;
  }

  let sessionId = persistedSession?.id || null;
  if (!sessionId) {
    try {
      sessionId = await ensureSession(courseId, sessionDate);
    } catch (error) {
      notify(error.message, true);
      return false;
    }
  }

  if (nextState === "open") {
    const { error } = await state.supabase
      .from("attendance_records")
      .delete()
      .eq("session_id", sessionId)
      .eq("participant_id", participantId);

    if (error) {
      notify(error.message, true);
      return false;
    }

    return true;
  }

  const { error } = await state.supabase
    .from("attendance_records")
    .upsert({
      session_id: sessionId,
      participant_id: participantId,
      present: nextState === "present",
    }, {
      onConflict: "session_id,participant_id",
    });

  if (error) {
    notify(error.message, true);
    return false;
  }

  return true;
}

async function clearBeatOutForParticipantSession(participantId, sessionDate, courseId) {
  if (!participantId || !sessionDate || !courseId || state.isOffline) {
    return;
  }

  const session = getSessionForCourseAndDate(courseId, sessionDate);
  if (!session) {
    return;
  }

  const existingEntry = getBeatOutEntryForParticipantSession(participantId, session.id);
  if (!existingEntry) {
    return;
  }

  const { error } = await state.supabase
    .from("beat_out_entries")
    .delete()
    .eq("id", existingEntry.id);

  if (error) {
    notify(getFriendlySupabaseMessage(error, "BEAT-OUT konnte nicht entfernt werden."), true);
  }
}

function applyLocalAttendanceChange(courseId, participantId, sessionDate, present) {
  const session = ensureLocalSession(courseId, sessionDate);
  const existing = state.records.find((record) => {
    return record.session_id === session.id && record.participant_id === participantId;
  });

  if (present === null) {
    if (existing) {
      state.records = state.records.filter((record) => {
        return !(record.session_id === session.id && record.participant_id === participantId);
      });
    }
    return;
  }

  if (existing) {
    existing.present = present;
  } else {
    state.records.push({
      session_id: session.id,
      participant_id: participantId,
      present,
    });
  }
}

function ensureLocalSession(courseId, sessionDate) {
  const existing = getSessionForCourseAndDate(courseId, sessionDate);
  if (existing) {
    return existing;
  }

  const offlineSession = {
    id: `offline:${courseId}:${sessionDate}`,
    course_id: courseId,
    session_date: sessionDate,
  };
  state.sessions.push(offlineSession);
  return offlineSession;
}

function queueOfflineAction(action) {
  state.pendingActions.push({
    id: `offline-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    ...action,
  });
  persistOfflineQueue();
}

async function flushOfflineQueue() {
  if (state.isOffline || !state.session || !state.pendingActions.length) {
    return;
  }

  const remaining = [];

  for (const action of state.pendingActions) {
    try {
      await executeOfflineAction(action);
    } catch (error) {
      remaining.push(action);
      console.error("Offline action failed", error);
    }
  }

  state.pendingActions = remaining;
  persistOfflineQueue();
}

async function executeOfflineAction(action) {
  if (action.type === "set-attendance") {
    const success = await saveAttendanceState(
      action.payload.courseId,
      action.payload.participantId,
      action.payload.sessionDate,
      action.payload.nextState,
    );
    if (!success) {
      throw new Error("Attendance sync failed");
    }
    return;
  }

  if (action.type === "set-attendance-all") {
    let sessionId;
    try {
      sessionId = await ensureSession(action.payload.courseId, action.payload.sessionDate);
    } catch (error) {
      throw error;
    }

    const payload = getParticipantsForCourse(action.payload.courseId).map((participant) => ({
      session_id: sessionId,
      participant_id: participant.id,
      present: action.payload.value,
    }));

    const { error } = await state.supabase
      .from("attendance_records")
      .upsert(payload, {
        onConflict: "session_id,participant_id",
      });

    if (error) {
      throw error;
    }
    return;
  }

  if (action.type === "create-sessions") {
    const payload = action.payload.dates.map((date) => ({
      course_id: action.payload.courseId,
      session_date: date,
      created_by: state.session.user.id,
    }));

    const { error } = await state.supabase
      .from("attendance_sessions")
      .insert(payload);

    if (error && !String(error.message).toLowerCase().includes("duplicate")) {
      throw error;
    }
  }
}

function persistOfflineCache() {
  if (!ENABLE_OFFLINE_MODE) {
    return;
  }
  const payload = {
    profile: state.profile,
    courses: state.courses,
    seasons: state.seasons,
    seasonBookings: state.seasonBookings,
    trainers: state.trainers,
    trainerDirectory: state.trainerDirectory,
    invites: state.invites,
    participants: state.participants,
    trialRequests: state.trialRequests,
    sessions: state.sessions,
      records: state.records,
      beatOutEntries: state.beatOutEntries,
      selectedCourseId: state.selectedCourseId,
    };
  localStorage.setItem(OFFLINE_CACHE_KEY, JSON.stringify(payload));
}

function hydrateFromOfflineCache() {
  if (!ENABLE_OFFLINE_MODE) {
    return;
  }
  const raw = localStorage.getItem(OFFLINE_CACHE_KEY);
  if (!raw) {
    return;
  }

  try {
    const cached = JSON.parse(raw);
    state.profile = cached.profile || state.profile;
    state.courses = Array.isArray(cached.courses) ? cached.courses : [];
    state.seasons = Array.isArray(cached.seasons) ? cached.seasons : [];
    state.seasonBookings = Array.isArray(cached.seasonBookings) ? cached.seasonBookings : [];
    state.trainers = Array.isArray(cached.trainers) ? cached.trainers : [];
    state.trainerDirectory = Array.isArray(cached.trainerDirectory) ? cached.trainerDirectory : [];
    state.invites = Array.isArray(cached.invites) ? cached.invites : [];
    state.participants = Array.isArray(cached.participants) ? cached.participants : [];
    state.trialRequests = Array.isArray(cached.trialRequests) ? cached.trialRequests : [];
    state.sessions = Array.isArray(cached.sessions) ? cached.sessions : [];
      state.records = Array.isArray(cached.records) ? cached.records : [];
      state.beatOutEntries = Array.isArray(cached.beatOutEntries) ? cached.beatOutEntries : [];
      state.selectedCourseId = cached.selectedCourseId || state.selectedCourseId;
      state.selectedSeasonId = null;
      state.attendanceSeasonId = null;
    } catch (error) {
      console.error("Offline cache konnte nicht geladen werden", error);
    }
  }

function loadOfflineQueue() {
  if (!ENABLE_OFFLINE_MODE) {
    return [];
  }
  const raw = localStorage.getItem(OFFLINE_QUEUE_KEY);
  if (!raw) {
    return [];
  }

  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function persistOfflineQueue() {
  if (!ENABLE_OFFLINE_MODE) {
    return;
  }
  localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(state.pendingActions));
}

async function clearLegacyOfflineState() {
  try {
    localStorage.removeItem("beatfield-offline-cache-v1");
    localStorage.removeItem("beatfield-offline-queue-v1");
    localStorage.removeItem("beatfield-offline-cache-v2");
    localStorage.removeItem("beatfield-offline-queue-v2");

    // Keep the registration: it owns push subscriptions even in live-data mode.

    if ("caches" in window) {
      const cacheKeys = await caches.keys();
      await Promise.all(
        cacheKeys
          .filter((key) => key.startsWith("beatfield-attendance-cache-"))
          .map((key) => caches.delete(key)),
      );
    }
  } catch (error) {
    console.error("Legacy offline state cleanup failed", error);
  }
}

function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) {
    return;
  }

  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./service-worker.js").then((registration) => {
      if (registration.waiting) {
        window.location.reload();
      }

      registration.addEventListener("updatefound", () => {
        const installingWorker = registration.installing;
        if (!installingWorker) {
          return;
        }

        installingWorker.addEventListener("statechange", () => {
          if (installingWorker.state === "installed" && navigator.serviceWorker.controller) {
            window.location.reload();
          }
        });
      });
    }).catch((error) => {
      console.error("Service worker registration failed", error);
    });
  });
}

function notify(message, isError = false) {
  const toast = document.querySelector("#actionToast");
  const toastMessage = document.querySelector("#actionToastMessage");
  const toastLabel = document.querySelector("#actionToastLabel");
  if (toast && toastMessage) {
    toastMessage.textContent = message;
    toastMessage.setAttribute("role", isError ? "alert" : "status");
    toast.dataset.tone = isError ? "error" : "success";
    if (toastLabel) {
      toastLabel.textContent = isError ? "Fehler" : "Erfolg";
    }
    toast.classList.remove("hidden");
    toast.classList.toggle("is-error", isError);
    window.clearTimeout(notify.toastTimerId);
    if (!isError) notify.toastTimerId = window.setTimeout(() => toast.classList.add("hidden"), 6000);
  }
  statusHeadline.textContent = isError ? "Aktion fehlgeschlagen" : "Status aktualisiert";
  statusText.textContent = message;
  if (statusMeta) {
    statusMeta.textContent = `${isError ? "Fehler" : "Letzte Aktion"} • ${formatStatusTimestamp()}`;
    statusMeta.dataset.locked = "true";
    window.clearTimeout(notify.resetTimerId);
    notify.resetTimerId = window.setTimeout(() => {
      if (!statusMeta) {
        return;
      }
      delete statusMeta.dataset.locked;
      if (state.session && state.profile) {
        statusMeta.textContent = "Bereit für den Tagesbetrieb";
      } else if (state.supabase) {
        statusMeta.textContent = "Warte auf Anmeldung";
      } else {
        statusMeta.textContent = "Setup offen";
      }
    }, 6000);
  }
}

function formatStatusTimestamp() {
  return new Date().toLocaleTimeString("de-DE", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

async function refreshVisibleData({ includeCourses = false, context = "Refresh", silent = false } = {}) {
  try {
    if (includeCourses) {
      await fetchVisibleCourses();
    }
    await fetchSupportData();
    persistOfflineCache();
    render();
    return true;
  } catch (error) {
    console.error(`${context} failed`, error);
    if (!silent) {
      notify("Daten konnten nicht vollständig aktualisiert werden.", true);
    }
    return false;
  }
}

function markOptimisticVisibility(key, durationMs = 15000) {
  state.optimisticVisibilityUntil[key] = Date.now() + durationMs;
}

function clearOptimisticVisibility(key) {
  state.optimisticVisibilityUntil[key] = 0;
}

function shouldPreserveFetchedList(key, currentList, fetchedList) {
  if (
    !state.acceptEmptyFetch[key]
    && Array.isArray(currentList)
    && currentList.length > 0
    && Array.isArray(fetchedList)
    && fetchedList.length === 0
  ) {
    return true;
  }

  const preserveUntil = state.optimisticVisibilityUntil[key] || 0;
  if (Date.now() > preserveUntil) {
    return false;
  }

  return Array.isArray(currentList)
    && currentList.length > 0
    && Array.isArray(fetchedList)
    && fetchedList.length === 0;
}

function mergeOptimisticItems(currentList, fetchedList) {
  const merged = new Map();

  (fetchedList || []).forEach((item) => {
    merged.set(item.id, item);
  });

  (currentList || []).forEach((item) => {
    if (!merged.has(item.id)) {
      merged.set(item.id, item);
    }
  });

  return Array.from(merged.values()).sort((left, right) => {
    return String(right.created_at || "").localeCompare(String(left.created_at || ""));
  });
}

function mergeAttendanceRecords(currentList, fetchedList) {
  const merged = new Map();

  (fetchedList || []).forEach((record) => {
    merged.set(`${record.session_id}:${record.participant_id}`, record);
  });

  (currentList || []).forEach((record) => {
    const key = `${record.session_id}:${record.participant_id}`;
    if (!merged.has(key)) {
      merged.set(key, record);
    }
  });

  return Array.from(merged.values());
}

function mergeBeatOutEntries(currentList, fetchedList) {
  const merged = new Map();

  (fetchedList || []).forEach((entry) => {
    merged.set(`${entry.session_id}:${entry.participant_id}`, entry);
  });

  (currentList || []).forEach((entry) => {
    const key = `${entry.session_id}:${entry.participant_id}`;
    if (!merged.has(key)) {
      merged.set(key, entry);
    }
  });

  return Array.from(merged.values()).sort((left, right) => {
    return String(right.created_at || "").localeCompare(String(left.created_at || ""));
  });
}

function getFriendlySupabaseMessage(error, fallback) {
  const message = String(error?.message || fallback || "").trim();
  const normalized = message.toLowerCase();

  if (
    normalized.includes("trainer_directory")
    || normalized.includes("trainer_directory_id")
    || normalized.includes("invited_email")
    || normalized.includes("season_bookings")
    || normalized.includes("season_id")
    || normalized.includes("seasons")
    || normalized.includes("selected_days")
    || normalized.includes("beat_out")
    || normalized.includes("beat out")
    || normalized.includes("session_overrides")
    || normalized.includes("source_session_id")
    || normalized.includes("target_session_id")
    || normalized.includes("exercise_library")
    || normalized.includes("exercise_favorites")
    || normalized.includes("finisher_library")
    || normalized.includes("finisher_favorites")
    || normalized.includes("warmup_library")
    || normalized.includes("warmup_favorites")
    || normalized.includes("campus_music")
    || normalized.includes("campus_specials")
    || normalized.includes("special_favorites")
    || normalized.includes("storage.objects")
    || normalized.includes("campus-music")
    || normalized.includes("campus-specials")
    || normalized.includes("notion_page_id")
  ) {
    return "Die App braucht das neueste Supabase-Schema. Bitte `supabase-schema.sql` noch einmal komplett im SQL Editor ausführen.";
  }

  if (normalized.includes("relation") && normalized.includes("does not exist")) {
    return "In Supabase fehlt noch mindestens eine Tabelle. Bitte `supabase-schema.sql` noch einmal komplett ausführen.";
  }

  return message || fallback || "Aktion fehlgeschlagen.";
}

function generateInviteCode() {
  return `BF-${Math.random().toString(36).slice(2, 6).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
}

function isRecoveryMode() {
  const fragment = window.location.hash || "";
  const query = window.location.search || "";
  return fragment.includes("type=recovery") || query.includes("type=recovery");
}

function buildInviteLink(code) {
  const url = new URL(config.siteUrl);
  url.searchParams.set("invite", code);
  return url.toString();
}

function loadCampusRecentItems() {
  try {
    const rawValue = window.localStorage.getItem(CAMPUS_RECENT_KEY);
    const parsed = rawValue ? JSON.parse(rawValue) : [];
    return Array.isArray(parsed) ? parsed.slice(0, 8) : [];
  } catch (error) {
    console.warn("Campus recent items could not be loaded", error);
    return [];
  }
}

function persistCampusRecentItems() {
  try {
    window.localStorage.setItem(CAMPUS_RECENT_KEY, JSON.stringify(state.campusRecentItems || []));
  } catch (error) {
    console.warn("Campus recent items could not be persisted", error);
  }
}

function loadCampusSavedSearches() {
  try {
    const rawValue = window.localStorage.getItem(CAMPUS_SAVED_SEARCHES_KEY);
    const parsed = rawValue ? JSON.parse(rawValue) : [];
    return Array.isArray(parsed) ? parsed.slice(0, 12) : [];
  } catch (error) {
    console.warn("Campus saved searches could not be loaded", error);
    return [];
  }
}

function persistCampusSavedSearches() {
  try {
    window.localStorage.setItem(CAMPUS_SAVED_SEARCHES_KEY, JSON.stringify(state.campusSavedSearches || []));
  } catch (error) {
    console.warn("Campus saved searches could not be persisted", error);
  }
}

function loadSavedWorkouts() {
  try {
    const rawValue = window.localStorage.getItem(CAMPUS_SAVED_WORKOUTS_KEY);
    const parsed = rawValue ? JSON.parse(rawValue) : [];
    return Array.isArray(parsed) ? parsed.slice(0, 24) : [];
  } catch (error) {
    console.warn("Saved workouts could not be loaded", error);
    return [];
  }
}

function persistSavedWorkouts() {
  try {
    window.localStorage.setItem(CAMPUS_SAVED_WORKOUTS_KEY, JSON.stringify(state.savedWorkouts || []));
  } catch (error) {
    console.warn("Saved workouts could not be persisted", error);
  }
}

function applyInviteCodeFromUrl() {
  const inviteCode = new URLSearchParams(window.location.search).get("invite");
  if (!inviteCode) {
    return;
  }

  const inviteInput = signupForm.querySelector('input[name="inviteCode"]');
  if (inviteInput) {
    inviteInput.value = inviteCode;
  }
}

function getToday() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getCurrentMonth() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}

function getDefaultSeasonId() {
  const today = getToday();
  const activeSeason = state.seasons.find((season) => season.start_date <= today && season.end_date >= today);
  return activeSeason?.id || state.seasons[0]?.id || null;
}

function calculateSeasonEndDate(startDate) {
  const date = new Date(`${startDate}T00:00:00`);
  date.setDate(date.getDate() + 27);
  return formatDateValue(date);
}

function getExpectedDayCount(packageType) {
  if (packageType === "1x TRAIN") {
    return 1;
  }

  if (packageType === "2x BEAT") {
    return 2;
  }

  return 3;
}

function syncBookingDayInputs() {
  if (!seasonBookingForm) {
    return;
  }

  const selectedPackage = bookingPackageSelect?.value || "1x TRAIN";
  const dayInputs = Array.from(seasonBookingForm.querySelectorAll('input[name="selectedDays"]'));

  if (selectedPackage === "3x REPEAT") {
    dayInputs.forEach((input) => {
      input.checked = true;
      input.disabled = true;
    });
    return;
  }

  dayInputs.forEach((input) => {
    input.disabled = false;
  });

  const selectedCount = dayInputs.filter((input) => input.checked).length;
  const maxCount = getExpectedDayCount(selectedPackage);
  if (selectedCount > maxCount) {
    let toUncheck = selectedCount - maxCount;
    dayInputs.slice().reverse().forEach((input) => {
      if (toUncheck > 0 && input.checked) {
        input.checked = false;
        toUncheck -= 1;
      }
    });
  }
}

function buildSeasonSessionPayload(startDate, endDate, seasonId = null, explicitDates = []) {
  const payload = [];
  const exactDates = Array.isArray(explicitDates) && explicitDates.length
    ? Array.from(new Set(explicitDates)).sort()
    : null;

  state.courses.forEach((course) => {
    if (course.special_date) return;
    const weekdayNumber = getWeekdayNumber(course.weekday);
    if (weekdayNumber === null) {
      return;
    }

    const matchingDates = exactDates
      ? exactDates.filter((date) => new Date(`${date}T00:00:00`).getDay() === weekdayNumber)
      : null;

    if (matchingDates) {
      matchingDates.forEach((date) => {
        payload.push({
          course_id: course.id,
          session_date: date,
          season_id: seasonId,
          created_by: state.session.user.id,
        });
      });
      return;
    }

    const start = new Date(`${startDate}T00:00:00`);
    const end = new Date(`${endDate}T00:00:00`);
    const cursor = new Date(start);
    while (cursor <= end) {
      if (cursor.getDay() === weekdayNumber) {
        payload.push({
          course_id: course.id,
          session_date: formatDateValue(cursor),
          season_id: seasonId,
          created_by: state.session.user.id,
        });
      }
      cursor.setDate(cursor.getDate() + 1);
    }
  });

  return payload;
}

function parseSeasonDateEntries(rawValue) {
  const matches = String(rawValue || "").match(/\d{4}-\d{2}-\d{2}|\d{1,2}\.\d{1,2}\.\d{4}/g) || [];
  const parsed = matches
    .map((value) => {
      if (value.includes("-")) {
        return value;
      }
      const [day, month, year] = value.split(".");
      return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
    })
    .filter((value) => /^\d{4}-\d{2}-\d{2}$/.test(value))
    .sort();

  return Array.from(new Set(parsed));
}

function handleGenerateSeasonDates() {
  if (!seasonForm) {
    return;
  }

  const startDate = String(new FormData(seasonForm).get("startDate") || "").trim();
  if (!startDate) {
    notify("Bitte zuerst ein Startdatum für die Season setzen.", true);
    return;
  }

  const endDate = calculateSeasonEndDate(startDate);
  state.seasonDraftDates = getGeneratedSeasonDates(startDate, endDate);
  renderSeasonDateEditor();
  notify(`${state.seasonDraftDates.length} Standardtermine für die Season geladen.`);
}

function handleAddSeasonDraftDate() {
  const dateValue = String(seasonDateDraftInput?.value || "").trim();
  if (!dateValue) {
    notify("Bitte zuerst ein Datum für den Season-Termin wählen.", true);
    return;
  }

  state.seasonDraftDates = Array.from(new Set([...state.seasonDraftDates, dateValue])).sort();
  if (seasonDateDraftInput) {
    seasonDateDraftInput.value = "";
  }
  renderSeasonDateEditor();
}

function getGeneratedSeasonDates(startDate, endDate) {
  const dates = new Set();
  const start = new Date(`${startDate}T00:00:00`);
  const end = new Date(`${endDate}T00:00:00`);
  const weekdayNumbers = Array.from(new Set(
    state.courses
      .map((course) => getWeekdayNumber(course.weekday))
      .filter((value) => value !== null),
  ));

  const cursor = new Date(start);
  while (cursor <= end) {
    if (weekdayNumbers.includes(cursor.getDay())) {
      dates.add(formatDateValue(cursor));
    }
    cursor.setDate(cursor.getDate() + 1);
  }

  return Array.from(dates).sort();
}

function getSeasonDatesWithoutMatchingCourse(dateValues) {
  return (dateValues || []).filter((date) => {
    const weekday = getWeekdayLabelFromDate(date);
    return !state.courses.some((course) => normalizeWeekdayLabel(course.weekday) === weekday);
  });
}

function getWeekdayLabelFromDate(dateValue) {
  const date = new Date(`${dateValue}T00:00:00`);
  const map = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];
  return map[date.getDay()] || "";
}

function addDaysToDate(dateValue, dayCount) {
  const date = new Date(`${dateValue}T00:00:00`);
  date.setDate(date.getDate() + dayCount);
  return formatDateValue(date);
}

function resolveSeasonIdForSession(sessionDate) {
  const season = getSelectedSeason();
  if (!season) {
    return null;
  }

  if (sessionDate < season.start_date || sessionDate > season.end_date) {
    return null;
  }

  return season.id;
}

function formatSelectedDays(days) {
  if (!Array.isArray(days) || !days.length) {
    return "Keine Tage";
  }

  return days.join(" + ");
}

function resolveRelevantCoursesForDays(selectedDays) {
  const relevantCourses = selectedDays.map((weekday) => {
    const normalizedWeekday = normalizeWeekdayLabel(weekday);
    const matches = state.courses.filter((course) => normalizeWeekdayLabel(course.weekday) === normalizedWeekday);
    return { weekday: normalizedWeekday, course: matches[0] || null, matchCount: matches.length };
  });

  const missingWeekdays = relevantCourses.filter((entry) => !entry.course).map((entry) => entry.weekday);
  if (missingWeekdays.length) {
    return {
      ok: false,
      message: `Für diese Trainingstage fehlt noch ein Kurs: ${missingWeekdays.join(", ")}.`,
    };
  }

  const ambiguousWeekdays = relevantCourses.filter((entry) => entry.matchCount > 1).map((entry) => entry.weekday);
  if (ambiguousWeekdays.length) {
    return {
      ok: false,
      message: `Bitte pro Trainingstag genau einen Kurs pflegen. Mehrfach gefunden für: ${ambiguousWeekdays.join(", ")}.`,
    };
  }

  return {
    ok: true,
    data: relevantCourses,
  };
}

function getAvailableSessionMoveTargets(participant, booking, sourceSessionId) {
  if (!participant || !booking || !sourceSessionId) {
    return [];
  }

  const season = state.seasons.find((entry) => entry.id === booking.season_id);
  if (!season) {
    return [];
  }

  const takenTargetSessionIds = new Set(
    state.sessionOverrides
      .filter((entry) => entry.participant_id === participant.id)
      .map((entry) => entry.target_session_id),
  );

  return getSeasonSessions(season.id)
    .filter((session) => {
      if (session.id === sourceSessionId) {
        return false;
      }
      if (takenTargetSessionIds.has(session.id)) {
        return false;
      }
      const course = state.courses.find((entry) => entry.id === session.course_id);
      if (!course) {
        return false;
      }
      return true;
    })
    .map((session) => ({
      session,
      course: state.courses.find((entry) => entry.id === session.course_id),
    }))
    .filter((entry) => entry.course)
    .sort((left, right) => String(left.session.session_date).localeCompare(String(right.session.session_date)));
}

async function removeSessionOverride(override, participantName = "Teilnehmer") {
  if (!override?.id) {
    return;
  }

  const deleteResult = await state.supabase
    .from("session_overrides")
    .delete()
    .eq("id", override.id);

  if (deleteResult.error) {
    notify(getFriendlySupabaseMessage(deleteResult.error, "Termin-Umbuchung konnte nicht aufgehoben werden."), true);
    return;
  }

  state.sessionOverrides = state.sessionOverrides.filter((entry) => entry.id !== override.id);
  render();
  notify(`Termin-Umbuchung für ${participantName} wurde aufgehoben.`);
  await refreshVisibleData({ context: "Session override delete refresh", silent: true });
}

function syncAttendanceDateWithSeasonSessions() {
  if (!attendanceDate) {
    return;
  }

  const course = getSelectedCourse();
  const season = getSelectedSeason();
  if (course?.special_date) {
    attendanceDate.value = course.special_date;
    return;
  }
  if (!course || !season) {
    return;
  }

  const seasonSessions = getSeasonSessionsForCourse(season.id, course.id);
  if (!seasonSessions.length) {
    return;
  }

  const availableDates = seasonSessions.map((session) => session.session_date);
  const currentValue = attendanceDate.value;
  if (availableDates.includes(currentValue)) {
    return;
  }

  const today = getToday();
  const nextDate = availableDates.find((date) => date >= today) || availableDates[0];
  attendanceDate.value = nextDate;
}

function normalizeWeekdayLabel(value) {
  const raw = String(value || "").trim().toLowerCase();
  const normalized = raw
    .replace(/\./g, "")
    .replace(/\s+/g, "")
    .replace(/s$/, "");

  const map = {
    so: "Sonntag",
    sonntag: "Sonntag",
    sunday: "Sonntag",
    mo: "Montag",
    montag: "Montag",
    monday: "Montag",
    di: "Dienstag",
    dienstag: "Dienstag",
    tue: "Dienstag",
    tuesday: "Dienstag",
    mi: "Mittwoch",
    mittwoch: "Mittwoch",
    wed: "Mittwoch",
    wednesday: "Mittwoch",
    do: "Donnerstag",
    donnerstag: "Donnerstag",
    thu: "Donnerstag",
    thursday: "Donnerstag",
    fr: "Freitag",
    freitag: "Freitag",
    fri: "Freitag",
    friday: "Freitag",
    sa: "Samstag",
    samstag: "Samstag",
    saturday: "Samstag",
  };

  return map[normalized] || String(value || "").trim();
}

function getNextSeasonStartDate(endDate) {
  const date = new Date(`${endDate}T00:00:00`);
  date.setDate(date.getDate() + 1);
  return formatDateValue(date);
}

function normalizeOptionalId(value) {
  if (value === null || value === undefined) {
    return null;
  }

  const normalized = String(value).trim();
  if (!normalized || normalized.toLowerCase() === "null" || normalized.toLowerCase() === "undefined") {
    return null;
  }

  return normalized;
}

function parseTrainerSelection(value) {
  const normalized = normalizeOptionalId(value);
  if (!normalized) {
    return { trainerId: null, directoryId: null };
  }

  if (normalized.startsWith("auth:")) {
    return {
      trainerId: normalized.replace("auth:", ""),
      directoryId: null,
    };
  }

  if (normalized.startsWith("directory:")) {
    return {
      trainerId: null,
      directoryId: normalized.replace("directory:", ""),
    };
  }

  return {
    trainerId: normalized,
    directoryId: null,
  };
}

function formatTrainerSelectionValue(trainerId, directoryId) {
  const normalizedTrainerId = normalizeOptionalId(trainerId);
  const normalizedDirectoryId = normalizeOptionalId(directoryId);
  if (normalizedTrainerId) {
    return `auth:${normalizedTrainerId}`;
  }
  if (normalizedDirectoryId) {
    return `directory:${normalizedDirectoryId}`;
  }
  return "";
}

function getTrainerSummaries() {
  const authSummaries = state.trainers.map((trainer) => ({
    key: `auth:${trainer.user_id}`,
    name: trainer.full_name,
  }));

  const manualSummaries = state.trainerDirectory
    .filter((entry) => !entry.linked_user_id)
    .map((entry) => ({
      key: `directory:${entry.id}`,
      name: entry.full_name,
    }));

  return [...authSummaries, ...manualSummaries];
}

function getCurrentMinutes() {
  const now = new Date();
  return (now.getHours() * 60) + now.getMinutes();
}

function getTimeInMinutes(value) {
  if (!value || !String(value).includes(":")) {
    return Number.POSITIVE_INFINITY;
  }

  const [hours, minutes] = String(value).split(":").map(Number);
  return (hours * 60) + minutes;
}

function slugify(value) {
  return String(value || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function getFileExtension(filename) {
  const value = String(filename || "").trim();
  const extension = value.includes(".") ? value.split(".").pop() : "";
  return String(extension || "").toLowerCase().replace(/[^a-z0-9]/g, "") || "";
}

function formatFileSize(bytes) {
  const size = Number(bytes || 0);
  if (!Number.isFinite(size) || size <= 0) {
    return "-";
  }
  if (size < 1024) {
    return `${size} B`;
  }
  if (size < 1024 * 1024) {
    return `${(size / 1024).toFixed(1)} KB`;
  }
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

function formatCampusRecentMeta(item) {
  const labels = {
    exercise: "Übung",
    finisher: "Finisher",
    warmup: "Warm-Up",
    music: "Musik",
    special: "Special",
  };
  const label = labels[item?.type] || "CAMPUS";
  const openedAt = item?.opened_at ? formatDateTimeLabel(item.opened_at) : "zuletzt geöffnet";
  return `${label} • ${openedAt}`;
}

function withTimeout(promise, timeoutMs, message) {
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      window.setTimeout(() => {
        reject(new Error(message));
      }, timeoutMs);
    }),
  ]);
}

function escapeCsvValue(value) {
  const stringValue = String(value ?? "");
  return `"${stringValue.replace(/"/g, '""')}"`;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatCampusDetailCopy(value) {
  const raw = String(value || "").trim();
  if (!raw) {
    return "";
  }

  const parts = raw
    .replace(/\r\n/g, "\n")
    .split(/\n+|•/g)
    .map((part) => part.trim())
    .filter(Boolean);

  if (parts.length <= 1) {
    return `<p class="exercise-copy">${escapeHtml(raw)}</p>`;
  }

  return `
    <ul class="exercise-copy-list">
      ${parts.map((part) => `<li>${escapeHtml(part)}</li>`).join("")}
    </ul>
  `;
}

// Dynamic revenue analysis for Seasons and single bookings.
(() => {
  const businessPanel = document.querySelector('#businessPanel');
  const revenueNav = document.querySelector('a[href="#businessPanel"]');
  if (!businessPanel) return;
  if (revenueNav) revenueNav.textContent = 'Umsatz';

  const section = document.createElement('section');
  section.className = 'kpi-section';
  section.innerHTML =     '<div class="kpi-section-head"><div><p class="eyebrow">Season</p><h3>Einnahmen im Überblick</h3></div><label><span class="stat-meta">Season auswählen</span><select id="revenueSeasonSelect" aria-label="Season für Umsatzauswertung auswählen"></select></label></div>' +
    '<p class="stat-meta">Season-Pakete zählen ab Buchung. DROP-INs zählen ab Buchung; eGYM und Hansefit erst nach einem als teilgenommen markierten Check-in.</p>' +
    '<div id="revenueCards" class="stats-grid stats-grid-primary"></div><div id="revenueBreakdown" class="table-wrap"></div>';
  businessPanel.insertBefore(section, businessPanel.querySelector('.kpi-section'));

  const select = section.querySelector('#revenueSeasonSelect');
  const cards = section.querySelector('#revenueCards');
  const breakdown = section.querySelector('#revenueBreakdown');
  let revenueSeasonId = null;
  const euro = value => new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR', minimumFractionDigits: 2 }).format(Number(value || 0));
  const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[char]);

  function selectedSeason() {
    const seasons = state.seasons.slice().sort((a, b) => String(b.start_date || '').localeCompare(String(a.start_date || '')));
    return seasons.find(season => season.id === revenueSeasonId)
      || seasons.find(season => season.status === 'aktiv')
      || seasons[0] || null;
  }

  function renderRevenueOverview() {
    const season = selectedSeason();
    const seasons = state.seasons.slice().sort((a, b) => String(b.start_date || '').localeCompare(String(a.start_date || '')));
    select.innerHTML = seasons.map(item => '<option value="' + escape(item.id) + '">' + escape(item.name) + ' · ' + escape(item.start_date) + ' bis ' + escape(item.end_date) + '</option>').join('');
    if (!season) { cards.innerHTML = '<p class="stat-meta">Lege zuerst eine Season an.</p>'; breakdown.innerHTML = ''; return; }
    revenueSeasonId = season.id;
    select.value = season.id;

    const packages = [['1x TRAIN',49], ['2x BEAT',79], ['3x REPEAT',99]].map(([label, unitPrice]) => {
      const count = state.seasonBookings.filter(entry => entry.season_id === season.id && entry.package_type === label).length;
      return { label, count, unitPrice, revenue: count * unitPrice, description: 'Season-Paket' };
    });
    const sessionIds = new Set(state.sessions.filter(entry => entry.season_id === season.id).map(entry => entry.id));
    const singles = [
      ['dropin','DROP-IN',15,'pro Buchung', entry => entry.status !== 'abgesagt'],
      ['egym','eGYM Wellpass',11.5,'pro teilgenommenem Check-in', entry => entry.status === 'teilgenommen'],
      ['hansefit','Hansefit',11.5,'pro teilgenommenem Check-in', entry => entry.status === 'teilgenommen'],
    ].map(([provider,label,unitPrice,description,qualifies]) => {
      const count = state.dropInBookings.filter(entry => (entry.booking_provider || 'dropin') === provider && sessionIds.has(entry.attendance_session_id) && qualifies(entry)).length;
      return { label, count, unitPrice, revenue: count * unitPrice, description, provider };
    });
    const packageRevenue = packages.reduce((sum, row) => sum + row.revenue, 0);
    const singleRevenue = singles.reduce((sum, row) => sum + row.revenue, 0);
    const dropInRevenue = singles.find((row) => row.provider === 'dropin')?.revenue || 0;
    const checkInRevenue = singles.filter(row => row.provider !== 'dropin').reduce((sum, row) => sum + row.revenue, 0);
    const total = packageRevenue + singleRevenue;
    const summary = [
      ['Season-Umsatz', euro(total), season.name + ' · alle erfassten Einnahmen'],
      ['Season-Pakete', euro(packageRevenue), packages.reduce((sum, row) => sum + row.count, 0) + ' gebuchte Pakete'],
      ['Einzelbuchungen', euro(dropInRevenue), singles[0].count + ' DROP-IN-Buchungen'],
      ['eGYM & Hansefit', euro(checkInRevenue), (singles[1].count + singles[2].count) + ' abgerechnete Check-ins'],
    ];
    cards.innerHTML = summary.map(([title,value,meta]) => '<article class="stat-card"><h3>' + escape(title) + '</h3><p class="hero-stat">' + escape(value) + '</p><p class="stat-meta">' + escape(meta) + '</p></article>').join('');
    breakdown.innerHTML = '<table><thead><tr><th>Einnahmequelle</th><th>Anzahl</th><th>Preis</th><th>Umsatz</th></tr></thead><tbody>' + [...packages, ...singles].map(row => '<tr><td><strong>' + escape(row.label) + '</strong><div class="stat-meta">' + escape(row.description) + '</div></td><td>' + row.count + '</td><td>' + euro(row.unitPrice) + '</td><td><strong>' + euro(row.revenue) + '</strong></td></tr>').join('') + '</tbody><tfoot><tr><td colspan="3"><strong>Gesamt</strong></td><td><strong>' + euro(total) + '</strong></td></tr></tfoot></table>';
  }

  select.addEventListener('change', () => { revenueSeasonId = select.value || null; renderRevenueOverview(); });
  const renderBusinessDashboardBase = renderBusinessDashboard;
  renderBusinessDashboard = function () { renderBusinessDashboardBase(); renderRevenueOverview(); };
})();

// Use Wix's actual paid amount for Season packages when a voucher was applied.
(() => {
  const renderBusinessDashboardBeforeActualRevenue = renderBusinessDashboard;
  const euro = value => new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR', minimumFractionDigits: 2 }).format(Number(value || 0));
  const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[char]);
  function renderActualRevenue() {
    const select = document.querySelector('#revenueSeasonSelect');
    const cards = document.querySelector('#revenueCards');
    const breakdown = document.querySelector('#revenueBreakdown');
    if (!select || !cards || !breakdown) return;
    const season = state.seasons.find(item => item.id === select.value) || state.seasons.find(item => item.status === 'aktiv');
    if (!season) return;
    const packages = [['1x TRAIN',49], ['2x BEAT',79], ['3x REPEAT',99]].map(([label, unitPrice]) => {
      const bookings = state.seasonBookings.filter(entry => entry.season_id === season.id && entry.package_type === label);
      const discounted = bookings.filter(entry => paidAmount(entry.paid_amount) !== null && paidAmount(entry.paid_amount) < unitPrice).length;
      const revenue = bookings.reduce((sum, entry) => sum + bookingPackageRevenue(entry, unitPrice), 0);
      return { label, count: bookings.length, unitPrice, revenue, description: ['Season-Paket', discounted ? discounted + ' rabattiert' : '', bookings.some(entry => paidAmount(entry.paid_amount) === null) ? 'Vorläufig: fehlende Wix-Zahlbeträge zum Listenpreis' : ''].filter(Boolean).join(' · ') };
    });
    const sessionIds = new Set(state.sessions.filter(entry => entry.season_id === season.id).map(entry => entry.id));
    const singles = [
      ['dropin','DROP-IN',15,'pro Buchung', entry => entry.status !== 'abgesagt'],
      ['egym','eGYM Wellpass',11.5,'pro teilgenommenem Check-in', entry => entry.status === 'teilgenommen'],
      ['hansefit','Hansefit',11.5,'pro teilgenommenem Check-in', entry => entry.status === 'teilgenommen'],
    ].map(([provider,label,unitPrice,description,qualifies]) => { const count = state.dropInBookings.filter(entry => (entry.booking_provider || 'dropin') === provider && sessionIds.has(entry.attendance_session_id) && qualifies(entry)).length; return {label,count,unitPrice,revenue:count*unitPrice,description,provider}; });
    const packageRevenue = packages.reduce((sum,row) => sum + row.revenue, 0);
    const singleRevenue = singles.reduce((sum,row) => sum + row.revenue, 0);
    const dropInRevenue = singles.find((row) => row.provider === 'dropin')?.revenue || 0;
    const checkInRevenue = singles.filter(row => row.provider !== 'dropin').reduce((sum,row) => sum + row.revenue, 0);
    const total = packageRevenue + singleRevenue;
    const summary = [
      ['Season-Umsatz', euro(total), season.name + ' · tatsächliche Einnahmen'],
      ['Season-Pakete', euro(packageRevenue), packages.reduce((sum,row) => sum + row.count, 0) + ' gebuchte Pakete'],
      ['Einzelbuchungen', euro(dropInRevenue), singles[0].count + ' DROP-IN-Buchungen'],
      ['eGYM & Hansefit', euro(checkInRevenue), (singles[1].count + singles[2].count) + ' abgerechnete Check-ins'],
    ];
    cards.innerHTML = summary.map(([title,value,meta]) => '<article class="stat-card"><h3>' + escape(title) + '</h3><p class="hero-stat">' + escape(value) + '</p><p class="stat-meta">' + escape(meta) + '</p></article>').join('');
    breakdown.innerHTML = '<table><thead><tr><th>Einnahmequelle</th><th>Anzahl</th><th>Preis</th><th>Umsatz</th></tr></thead><tbody>' + [...packages,...singles].map(row => '<tr><td><strong>' + escape(row.label) + '</strong><div class="stat-meta">' + escape(row.description) + '</div></td><td>' + row.count + '</td><td>' + euro(row.unitPrice) + '</td><td><strong>' + euro(row.revenue) + '</strong></td></tr>').join('') + '</tbody><tfoot><tr><td colspan="3"><strong>Gesamt</strong></td><td><strong>' + euro(total) + '</strong></td></tr></tfoot></table>';
  }
  document.querySelector('#revenueSeasonSelect')?.addEventListener('change', () => window.setTimeout(renderActualRevenue));
  renderBusinessDashboard = function () { renderBusinessDashboardBeforeActualRevenue(); renderActualRevenue(); };
})();

// Download the selected Season's revenue as a CSV file.
(() => {
  const unitPrices = { '1x TRAIN': 49, '2x BEAT': 79, '3x REPEAT': 99 };
  const csvCell = value => '"' + String(value ?? '').replace(/"/g, '""') + '"';
  const money = value => Number(value || 0).toFixed(2).replace('.', ',');

  function downloadRevenueCsv() {
    const select = document.querySelector('#revenueSeasonSelect');
    const season = state.seasons.find(item => item.id === select?.value) || state.seasons.find(item => item.status === 'aktiv');
    if (!season) return;
    const bookings = state.seasonBookings.filter(entry => entry.season_id === season.id);
    const sessionIds = new Set(state.sessions.filter(entry => entry.season_id === season.id).map(entry => entry.id));
    const rows = [
      ['BEATFIELD Umsatzexport'],
      ['Season', season.name, 'Zeitraum', season.start_date || '', season.end_date || ''],
      [],
      ['Season-Pakete'],
      ['Teilnehmer', 'Paket', 'Trainingstage', 'Listenpreis EUR', 'Tatsächlich gezahlt EUR', 'Rabatt EUR']
    ];
    let total = 0;
    bookings.sort((a, b) => String(a.full_name || '').localeCompare(String(b.full_name || ''), 'de')).forEach(booking => {
      const listPrice = unitPrices[booking.package_type] || 0;
      const paid = paidAmount(booking.paid_amount);
      const actual = paid ?? listPrice;
      total += actual;
      rows.push([booking.full_name || '', booking.package_type || '', (booking.selected_days || []).join(', '), money(listPrice), money(actual), money(Math.max(listPrice - actual, 0))]);
    });
    rows.push([]);
    rows.push(['Weitere Einnahmen']);
    rows.push(['Quelle', 'Abgerechnete Anzahl', 'Preis je Einheit EUR', 'Umsatz EUR', 'Grundlage']);
    const sources = [
      ['DROP-IN', 'dropin', 15, 'Buchungen ohne Absage', entry => entry.status !== 'abgesagt'],
      ['eGYM Wellpass', 'egym', 11.5, 'Check-ins mit Status teilgenommen', entry => entry.status === 'teilgenommen'],
      ['Hansefit', 'hansefit', 11.5, 'Check-ins mit Status teilgenommen', entry => entry.status === 'teilgenommen']
    ];
    sources.forEach(([label, provider, price, basis, qualifies]) => {
      const count = state.dropInBookings.filter(entry => (entry.booking_provider || 'dropin') === provider && sessionIds.has(entry.attendance_session_id) && qualifies(entry)).length;
      const revenue = count * price;
      total += revenue;
      rows.push([label, count, money(price), money(revenue), basis]);
    });
    rows.push([]);
    rows.push(['GESAMTUMSATZ', '', '', money(total)]);
    const csv = String.fromCharCode(0xFEFF) + rows.map(row => row.map(csvCell).join(';')).join(String.fromCharCode(13, 10));
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'BEATFIELD-Umsatz-' + String(season.name || 'Season').replace(/[^a-z0-9]+/gi, '-') + '.csv';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  function renderRevenueDownload() {
    const select = document.querySelector('#revenueSeasonSelect');
    const header = select?.closest('.kpi-section-head');
    if (!header) return;
    let button = document.querySelector('#revenueDownload');
    if (!button) {
      button = document.createElement('button');
      button.id = 'revenueDownload';
      button.type = 'button';
      button.className = 'btn secondary';
      button.textContent = 'Umsatz herunterladen (CSV)';
      header.appendChild(button);
    }
    button.onclick = downloadRevenueCsv;
  }

  const renderBusinessDashboardBeforeRevenueDownload = renderBusinessDashboard;
  renderBusinessDashboard = function () {
    renderBusinessDashboardBeforeRevenueDownload();
    renderRevenueDownload();
  };
  renderRevenueDownload();
})();

/* Dashboard data composition. Kept separate so all existing workflows remain untouched. */
(() => {
  const dashboardWeek = document.querySelector("#dashboardWeek");
  const dashboardOpenAttendance = document.querySelector("#dashboardOpenAttendance");
  const dashboardRevenue = document.querySelector("#dashboardRevenue");
  const dashboardRevenueSection = document.querySelector("#dashboardRevenueSection");
  const money = (value) => new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR", minimumFractionDigits: 2 }).format(Number(value || 0));
  const dashboardSeason = () => state.seasons.find((season) => season.status === "aktiv") || state.seasons.slice().sort((left, right) => String(right.start_date || "").localeCompare(String(left.start_date || "")))[0] || null;

  function renderOpenAttendance() {
    if (!dashboardOpenAttendance) return;
    dashboardOpenAttendance.replaceChildren();
    if (!state.courses.length) return;
    const courses = new Map(state.courses.map((course) => [course.id, course]));
    const today = getToday();
    const now = getCurrentMinutes();
    const rows = state.sessions
      .filter((session) => courses.has(session.course_id) && (session.session_date < today
        || (session.session_date === today && getTimeInMinutes(courses.get(session.course_id).time) <= now)))
      .map((session) => ({
        session,
        course: courses.get(session.course_id),
        counts: getRosterCounts(getAttendanceParticipantsForCourse(session.course_id, session.id), session.id),
      }))
      .filter(({ counts }) => counts.open > 0)
      .sort((a, b) => b.session.session_date.localeCompare(a.session.session_date)
        || String(b.course.time || "").localeCompare(String(a.course.time || "")));
    if (!rows.length) {
      dashboardOpenAttendance.innerHTML = '<div class="dashboard-empty"><strong>Keine offenen Anwesenheiten</strong><span>Für deine bisherigen Kurstermine fehlt kein Eintrag.</span></div>';
      return;
    }
    for (const { session, course, counts } of rows) {
      const card = document.createElement("article");
      card.className = "dashboard-week-card";
      card.innerHTML = `<div class="dashboard-week-date"><strong>${escapeHtml(formatCompactDateLabel(session.session_date))}</strong><span>${escapeHtml(course.time ? course.time.slice(0, 5) + " Uhr" : "")}</span></div><div class="dashboard-week-course"><strong>${escapeHtml(course.name)}</strong><span>${escapeHtml(course.location || "")}</span></div><div class="dashboard-week-count"><strong>${counts.open} von ${counts.total}</strong><span>offen</span></div><button type="button" class="ghost">Offene pflegen</button>`;
      card.querySelector("button").addEventListener("click", () => openTodaySession(session.id, { onlyOpen: true }));
      dashboardOpenAttendance.append(card);
    }
  }

  function renderWeek() {
    if (!dashboardWeek) return;
    const today = getToday();
    const endDate = new Date(`${today}T12:00:00`);
    endDate.setDate(endDate.getDate() + 6);
    const lastDate = endDate.toISOString().slice(0, 10);
    const rows = state.sessions.filter((session) => session.session_date >= today && session.session_date <= lastDate)
      .map((session) => ({ session, course: state.courses.find((course) => course.id === session.course_id) }))
      .filter((entry) => entry.course)
      .sort((left, right) => `${left.session.session_date}-${left.course.time || ""}`.localeCompare(`${right.session.session_date}-${right.course.time || ""}`));
    if (!rows.length) {
      dashboardWeek.innerHTML = '<div class="dashboard-empty"><strong>Keine Termine in den nächsten sieben Tagen geplant.</strong><span>Plane Sessions über Training, damit sie hier erscheinen.</span></div>';
      return;
    }
    dashboardWeek.innerHTML = "";
    rows.slice(0, 9).forEach(({ session, course }) => {
      const snapshot = getCourseStatusSnapshot(course);
      const card = document.createElement("article");
      card.className = "dashboard-week-card";
      card.innerHTML = `<div class="dashboard-week-date"><strong>${escapeHtml(getWeekdayLabelFromDate(session.session_date))}</strong><span>${escapeHtml(formatCompactDateLabel(session.session_date))}</span></div><div class="dashboard-week-course"><strong>${escapeHtml(course.name)}</strong><span>${escapeHtml(course.time ? `${course.time.slice(0, 5)} Uhr` : "Uhrzeit offen")}</span></div><div class="dashboard-week-count"><strong>${snapshot.participants.length}</strong><span>Teilnehmende</span></div><button type="button" class="ghost">Öffnen</button>`;
      card.querySelector("button").addEventListener("click", () => openTodaySession(session.id));
      dashboardWeek.appendChild(card);
    });
  }

  function renderSeason() {
    if (!todayInsights) return;
    todayInsights.innerHTML = "";
    const season = dashboardSeason();
    if (!season) {
      todayInsights.innerHTML = '<div class="dashboard-empty"><strong>Keine Season angelegt.</strong><span>Lege unter Verwaltung eine Season an, um Teilnehmer und Kennzahlen zu sehen.</span></div>';
      return;
    }
    const bookings = state.seasonBookings.filter((booking) => booking.season_id === season.id);
    const packageCounts = ["1x TRAIN", "2x BEAT", "3x REPEAT"].map((label) => ({ label, count: bookings.filter((booking) => booking.package_type === label).length }));
    const sessionIds = new Set(state.sessions.filter((session) => session.season_id === season.id).map((session) => session.id));
    const beatOuts = state.beatOutEntries.filter((entry) => sessionIds.has(entry.session_id)).length;
    [
      { title: "Season", value: season.name, meta: `${formatCompactDateLabel(season.start_date)} bis ${formatCompactDateLabel(season.end_date)}`, tone: "season" },
      { title: "Teilnehmer", value: bookings.length, meta: "aktive Season-Buchungen", tone: "default" },
      { title: "Paketmix", value: packageCounts.map((entry) => `${entry.count}× ${entry.label.replace(/^[0-9]x\s/, "")}`).join(" · "), meta: "gebuchte Pakete", tone: "default" },
      { title: "BEAT-OUTs", value: beatOuts, meta: beatOuts ? "in dieser Season eingetragen" : "keine Einträge in dieser Season", tone: beatOuts ? "warning" : "default" },
    ].forEach((item) => {
      const card = document.createElement("article");
      card.className = `dashboard-summary-card dashboard-summary-card-${item.tone}`;
      card.innerHTML = `<h4>${escapeHtml(item.title)}</h4><p>${escapeHtml(item.value)}</p><span>${escapeHtml(item.meta)}</span>`;
      todayInsights.appendChild(card);
    });
  }

  function renderRevenue() {
    if (!dashboardRevenue || !dashboardRevenueSection) return;
    dashboardRevenueSection.classList.toggle("hidden", !isAdmin());
    if (!isAdmin()) return;
    const season = dashboardSeason();
    if (!season) {
      dashboardRevenue.innerHTML = '<div class="dashboard-empty"><strong>Umsatz noch nicht verfügbar.</strong><span>Lege zuerst eine Season an.</span></div>';
      return;
    }
    const prices = { "1x TRAIN": 49, "2x BEAT": 79, "3x REPEAT": 99 };
    const packages = Object.entries(prices).map(([label, listPrice]) => {
      const bookings = state.seasonBookings.filter((booking) => booking.season_id === season.id && booking.package_type === label);
      return { label, count: bookings.length, revenue: bookings.reduce((sum, booking) => sum + bookingPackageRevenue(booking, listPrice), 0) };
    });
    const sessionIds = new Set(state.sessions.filter((session) => session.season_id === season.id).map((session) => session.id));
    const singles = [
      { label: "DROP-IN", provider: "dropin", price: 15, qualifies: (entry) => entry.status !== "abgesagt" },
      { label: "eGYM", provider: "egym", price: 11.5, qualifies: (entry) => entry.status === "teilgenommen" },
      { label: "Hansefit", provider: "hansefit", price: 11.5, qualifies: (entry) => entry.status === "teilgenommen" },
    ].map((item) => { const count = state.dropInBookings.filter((entry) => (entry.booking_provider || "dropin") === item.provider && sessionIds.has(entry.attendance_session_id) && item.qualifies(entry)).length; return { ...item, count, revenue: count * item.price }; });
    const packageRevenue = packages.reduce((sum, item) => sum + item.revenue, 0);
    const singleRevenue = singles.reduce((sum, item) => sum + item.revenue, 0);
    const dropInRevenue = singles.find((item) => item.provider === "dropin")?.revenue || 0;
    const total = packageRevenue + singleRevenue;
    const rows = [...packages, ...singles];
    const maxRevenue = Math.max(...rows.map((item) => item.revenue), 1);
    dashboardRevenue.innerHTML = `<article class="dashboard-revenue-total"><span>Season-Umsatz</span><strong>${escapeHtml(money(total))}</strong><p>${escapeHtml(season.name)} · tatsächliche Einnahmen</p></article><article class="dashboard-revenue-mix"><div class="dashboard-revenue-kpis"><span><strong>${escapeHtml(money(packageRevenue))}</strong>Season-Pakete</span><span><strong>${escapeHtml(money(dropInRevenue))}</strong>DROP-INs</span></div><div class="dashboard-revenue-bars">${rows.map((item) => `<div class="dashboard-revenue-row"><span>${escapeHtml(item.label)} <b>${item.count}</b></span><div><i style="--revenue-width:${Math.round((item.revenue / maxRevenue) * 100)}%"></i></div><strong>${escapeHtml(money(item.revenue))}</strong></div>`).join("")}</div></article>`;
  }

  renderTodayDashboard = function () {
    renderTodaySchedule();
    renderOpenAttendance();
    todayCards.innerHTML = "";
    if (!state.courses.length) {
      todayCards.appendChild(emptyStateTemplate.content.cloneNode(true));
      if (todayInsights) todayInsights.innerHTML = "";
      if (dashboardWeek) dashboardWeek.innerHTML = "";
      if (dashboardRevenue) dashboardRevenue.innerHTML = "";
      return;
    }
    const today = getToday();
    const sessions = state.sessions.filter((session) => session.session_date === today);
    const sessionIds = new Set(sessions.map((session) => session.id));
    const present = state.records.filter((record) => sessionIds.has(record.session_id) && record.present).length;
    const openTrials = getOpenTrialRequests();
    const nextSession = getTodaySessionTarget();
    const nextCourse = nextSession ? state.courses.find((course) => course.id === nextSession.course_id) : null;
    [
      { title: "Nächster Termin", value: nextCourse ? nextCourse.name : "Kein Termin mehr", meta: nextCourse?.time ? `${nextCourse.time.slice(0, 5)} Uhr · ${nextCourse.location || "Ort offen"}` : "Heute ist kein weiteres Training geplant", action: nextSession ? () => openTodaySession(nextSession.id) : null, tone: "focus" },
      { title: "Check-ins", value: `${present} / ${sessions.reduce((sum, session) => sum + getAttendanceParticipantsForCourse(session.course_id, session.id).length, 0)}`, meta: sessions.length ? `${sessions.length} Session${sessions.length === 1 ? "" : "s"} heute` : "keine Session heute", tone: "default" },
      { title: "Probetraining", value: openTrials.length, meta: openTrials.length ? "offene Anfragen" : "keine offenen Anfragen", action: openTrials.length ? () => setActiveSection("#trialsPanel") : null, tone: "default" },
    ].forEach((item) => {
      const card = document.createElement("article");
      card.className = `dashboard-summary-card dashboard-summary-card-${item.tone}`;
      card.innerHTML = `<h4>${escapeHtml(item.title)}</h4><p>${escapeHtml(item.value)}</p><span>${escapeHtml(item.meta)}</span>`;
      if (item.action) {
        card.classList.add("dashboard-card-clickable"); card.tabIndex = 0; card.setAttribute("role", "button");
        card.addEventListener("click", item.action);
        card.addEventListener("keydown", (event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); item.action(); } });
      }
      todayCards.appendChild(card);
    });
    renderWeek(); renderSeason(); renderRevenue();
  };

  document.querySelectorAll("[data-dashboard-target]").forEach((button) => button.addEventListener("click", () => setActiveSection(button.dataset.dashboardTarget)));
})();

/* Compact Workout Campus dashboard: preparation first, libraries second. */
(() => {
  const nextWorkout = document.querySelector("#campusNextWorkout");
  const workoutFlow = document.querySelector("#campusWorkoutFlow");
  const campusOverview = document.querySelector("#campusOverviewGrid");
  const campusRecent = document.querySelector("#campusRecentGrid");

  function openCampusTarget(target) {
    setActiveSection(target);
  }

  function renderCampusNextTraining() {
    if (!nextWorkout) return;
    const today = getToday();
    const upcoming = state.sessions
      .filter((session) => String(session.session_date || "") >= today)
      .map((session) => ({ session, course: state.courses.find((course) => course.id === session.course_id) }))
      .filter((entry) => entry.course)
      .sort((left, right) => `${left.session.session_date}-${left.course.time || ""}`.localeCompare(`${right.session.session_date}-${right.course.time || ""}`));
    const next = upcoming[0] || null;
    if (!next) {
      nextWorkout.innerHTML = '<div class="campus-dashboard-empty"><strong>Kein kommender Termin geplant.</strong><span>Lege eine Session im Trainingsbereich an, damit sie hier erscheint.</span><button type="button" class="primary" data-campus-dashboard-target="#workoutBuilderPanel">Workout vorbereiten</button></div>';
      return;
    }
    const snapshot = getCourseStatusSnapshot(next.course);
    nextWorkout.innerHTML = `<article class="campus-next-card"><div><p class="eyebrow">${escapeHtml(formatDateLabel(next.session.session_date))} · ${escapeHtml(next.course.time ? `${next.course.time.slice(0, 5)} Uhr` : "Uhrzeit offen")}</p><h4>${escapeHtml(next.course.name)}</h4><p>${escapeHtml(next.course.location || "Trainingsort noch offen")}</p></div><div class="campus-next-meta"><strong>${snapshot.participants.length}</strong><span>Teilnehmende</span></div><div class="campus-next-actions"><button type="button" class="primary" data-campus-dashboard-target="#workoutBuilderPanel">Workout öffnen</button><button type="button" class="ghost" data-campus-next-session="${escapeHtml(next.session.id)}">Kurs öffnen</button></div></article>`;
    nextWorkout.querySelector("[data-campus-next-session]")?.addEventListener("click", () => openTodaySession(next.session.id));
  }

  function renderCampusFlow() {
    if (!workoutFlow) return;
    const selection = getWorkoutBuilderSelection();
    const config = getWorkoutBuilderTemplateConfig();
    const title = selection.title || "Neues Workout";
    workoutFlow.innerHTML = `
      <article class="campus-flow-intro"><span>Workout</span><strong>${escapeHtml(title)}</strong><p>${escapeHtml([selection.templateTitle, selection.focus, selection.duration].filter(Boolean).join(" · ") || "Noch nicht vollständig zusammengestellt")}</p></article>
      <article class="campus-flow-card"><span>01</span><div><small>Warm-Up</small><strong>${escapeHtml(selection.warmup?.title || "Noch nicht gewählt")}</strong><p>${escapeHtml(selection.warmup ? [getWarmupTypeLabel(selection.warmup), getWarmupDurationLabel(selection.warmup)].filter(Boolean).join(" · ") || "Ausgewählt" : "Wähle einen Einstieg.")}</p></div></article>
      <article class="campus-flow-card"><span>02</span><div><small>${escapeHtml(selection.templateTitle)}</small><strong>${escapeHtml(config.title)}</strong><p>${escapeHtml(`${selection.exercises.length} von ${config.slots} Übungen gewählt`)}</p></div></article>
      <article class="campus-flow-card"><span>03</span><div><small>Finisher</small><strong>${escapeHtml(selection.finisher?.title || "Noch nicht gewählt")}</strong><p>${escapeHtml(selection.finisher ? [getFinisherTypeLabel(selection.finisher), getFinisherDurationLabel(selection.finisher)].filter(Boolean).join(" · ") || "Ausgewählt" : "Wähle einen Abschluss.")}</p></div></article>`;
  }

  function renderCampusSavedWorkouts() {
    if (!campusRecent) return;
    const workouts = (state.savedWorkouts || []).slice().sort((left, right) => String(right.updated_at || right.saved_at || right.created_at || "").localeCompare(String(left.updated_at || left.saved_at || left.created_at || ""))).slice(0, 6);
    if (!workouts.length) {
      campusRecent.innerHTML = '<div class="campus-dashboard-empty"><strong>Noch keine Workouts gespeichert.</strong><span>Erstelle im Workout Builder eine Vorlage, um sie später schnell wiederzuverwenden.</span><button type="button" class="ghost" data-campus-dashboard-target="#workoutBuilderPanel">Workout Builder öffnen</button></div>';
      return;
    }
    campusRecent.innerHTML = workouts.map((workout) => `<article class="campus-saved-workout"><div><strong>${escapeHtml(workout.title || "BEATFIELD Workout")}</strong><p>${escapeHtml([workout.template === "tabata" ? "Tabata" : "Zirkel", workout.focus, workout.duration].filter(Boolean).join(" · ") || "Workout-Vorlage")}</p></div><div class="mini-actions"><button type="button" class="ghost" data-campus-load-workout="${escapeHtml(workout.id)}">Laden</button><button type="button" class="primary" data-campus-open-workout="${escapeHtml(workout.id)}">Öffnen</button></div></article>`).join("");
    campusRecent.querySelectorAll("[data-campus-load-workout]").forEach((button) => button.addEventListener("click", () => applySavedWorkout(button.dataset.campusLoadWorkout)));
    campusRecent.querySelectorAll("[data-campus-open-workout]").forEach((button) => button.addEventListener("click", () => { applySavedWorkout(button.dataset.campusOpenWorkout); openCampusTarget("#workoutBuilderPanel"); }));
  }

  function renderCampusLibrary() {
    if (!campusOverview) return;
    const entries = [
      { title: "Übungen", count: state.exercises.length, panel: "#exercisePanel" },
      { title: "Warm-Ups", count: state.warmups.length, panel: "#warmupPanel" },
      { title: "Finisher", count: state.finishers.length, panel: "#finisherPanel" },
      { title: "Musik", count: state.music.length, panel: "#musicPanel" },
      { title: "Specials", count: state.specials.length, panel: "#specialsPanel" },
    ];
    campusOverview.innerHTML = entries.map((entry) => `<button type="button" class="campus-library-card" data-campus-dashboard-target="${escapeHtml(entry.panel)}"><strong>${escapeHtml(String(entry.count))}</strong><span>${escapeHtml(entry.title)}</span><small>Öffnen</small></button>`).join("");
  }

  renderCampusOverview = function () {
    renderCampusNextTraining();
    renderCampusFlow();
    renderCampusSavedWorkouts();
    renderCampusLibrary();
  };

  campusPanel?.addEventListener("click", (event) => {
    const button = event.target.closest("[data-campus-dashboard-target]");
    if (!button) return;
    event.preventDefault();
    openCampusTarget(button.dataset.campusDashboardTarget);
  });
})();
