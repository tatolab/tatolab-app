import type { TatolabBackend } from "./tatolab_backend";
import type {
  TatolabCommandName,
  TatolabCommandSignatures,
  TatolabElectronBridge,
} from "../../shared/tatolab_electron_bridge_contract";

/** The backend inside the Electron app: its commands and status event through the preload's bridge, each refusal rejected in the main process's own words. */
export function createElectronTatolabBackend(tatolabElectronBridge: TatolabElectronBridge): TatolabBackend {
  async function invokeTatolabCommand<CommandName extends TatolabCommandName>(
    commandName: CommandName,
    commandArguments: TatolabCommandSignatures[CommandName]["commandArguments"],
  ): Promise<TatolabCommandSignatures[CommandName]["answer"]> {
    const commandAnswer = await tatolabElectronBridge.invokeTatolabCommand(commandName, commandArguments);
    if (!commandAnswer.ok) throw commandAnswer.refusal;
    return commandAnswer.value;
  }
  return {
    getTatolabStatus: () => invokeTatolabCommand("get_tatolab_status", undefined),
    linkCommandLineTool: async () => {
      await invokeTatolabCommand("link_command_line_tool", undefined);
    },
    quitTatolabApp: async () => {
      await invokeTatolabCommand("quit_tatolab_app", undefined);
    },
    readProjectLogRecords: (projectDirectory, narrowing, after, until) =>
      invokeTatolabCommand("read_project_log_records", { project_directory: projectDirectory, project_id: narrowing.project_id, action: narrowing.action, after, until }),
    followProjectLogRecords: async (projectDirectory) => {
      await invokeTatolabCommand("follow_project_log_records", { project_directory: projectDirectory });
    },
    stopFollowingProjectLogRecords: async (projectDirectory) => {
      await invokeTatolabCommand("stop_following_project_log_records", { project_directory: projectDirectory });
    },
    onProjectLogRecordsWritten: (listener) => tatolabElectronBridge.onProjectLogRecordsWritten(listener),
    describeCompGraph: (compId) => invokeTatolabCommand("describe_comp_graph", { comp: compId }),
    readNodeContents: (projectId, node) => invokeTatolabCommand("read_node_contents", { project_id: projectId, node }),
    followCompGraphChanges: async (compId) => {
      await invokeTatolabCommand("follow_comp_graph_changes", { comp: compId });
    },
    stopFollowingCompGraphChanges: async (compId) => {
      await invokeTatolabCommand("stop_following_comp_graph_changes", { comp: compId });
    },
    onCompGraphChanged: (listener) => tatolabElectronBridge.onCompGraphChanged(listener),
    listNodeTypes: (projectDirectory) => invokeTatolabCommand("list_node_types", { project_directory: projectDirectory }),
    describeNodeTypes: (projectDirectory, nodeTypes) => invokeTatolabCommand("describe_node_types", { project_directory: projectDirectory, node_types: nodeTypes }),
    listProjectAssets: (projectDirectory) => invokeTatolabCommand("list_project_assets", { project_directory: projectDirectory }),
    importAssetsIntoTheOpenProject: (media) => invokeTatolabCommand("import_assets_into_the_open_project", { media }),
    readAssetPreviewOfTheOpenProject: (asset) => invokeTatolabCommand("read_asset_preview_of_the_open_project", { asset }),
    listPerformanceRecordings: () => invokeTatolabCommand("list_performance_recordings", undefined),
    startAPerformanceRecordingOfTheOpenProject: async (counts) => {
      await invokeTatolabCommand("start_a_performance_recording_of_the_open_project", counts);
    },
    changeAPerformanceRecording: async (recording, change) => {
      await invokeTatolabCommand("change_a_performance_recording", { recording, change });
    },
    exportAPerformanceRecording: (recording, suggestedName) => invokeTatolabCommand("export_a_performance_recording", { recording, suggested_name: suggestedName }),
    readAStretchOfAPerformanceRecording: (recording, stretch) => invokeTatolabCommand("read_a_stretch_of_a_performance_recording", { recording, stretch }),
    readThePicturesOfAPerformanceRecording: (recording, row) => invokeTatolabCommand("read_the_pictures_of_a_performance_recording", { recording, row }),
    readABlockOfAPerformanceRecording: (recording, block) => invokeTatolabCommand("read_a_block_of_a_performance_recording", { recording, block }),
    readTheTotalsOfAPerformanceRecording: (recording, part) => invokeTatolabCommand("read_the_totals_of_a_performance_recording", { recording, part }),
    readTheLogLinesOfAPerformanceRecording: (recording, part) => invokeTatolabCommand("read_the_log_lines_of_a_performance_recording", { recording, part }),
    readTheLatePicturesOfAPerformanceRecording: (recording, row) => invokeTatolabCommand("read_the_late_pictures_of_a_performance_recording", { recording, row }),
    readTheMeshesOfAPerformanceRecording: (recording) => invokeTatolabCommand("read_the_meshes_of_a_performance_recording", { recording }),
    readTheShaderNumbersOfAPerformanceRecording: (recording) => invokeTatolabCommand("read_the_shader_numbers_of_a_performance_recording", { recording }),
    findABlockOfAPerformanceRecording: (recording, search) => invokeTatolabCommand("find_a_block_of_a_performance_recording", { recording, search }),
    compareTwoPerformanceRecordings: (a, b) => invokeTatolabCommand("compare_two_performance_recordings", { a, b }),
    exportATableComparingPerformanceRecordings: (table, suggestedName) => invokeTatolabCommand("export_a_table_comparing_performance_recordings", { table, suggested_name: suggestedName }),
    followPerformanceRecordings: async () => {
      await invokeTatolabCommand("follow_performance_recordings", undefined);
    },
    stopFollowingPerformanceRecordings: async () => {
      await invokeTatolabCommand("stop_following_performance_recordings", undefined);
    },
    onPerformanceRecordingsChanged: (listener) => tatolabElectronBridge.onPerformanceRecordingsChanged(listener),
    followLivePerformance: async (projectDirectory) => {
      await invokeTatolabCommand("follow_live_performance", { project_directory: projectDirectory });
    },
    stopFollowingLivePerformance: async (projectDirectory) => {
      await invokeTatolabCommand("stop_following_live_performance", { project_directory: projectDirectory });
    },
    onLivePerformanceMeasured: (listener) => tatolabElectronBridge.onLivePerformanceMeasured(listener),
    followFinishedPictures: async (projectDirectory, node) => {
      await invokeTatolabCommand("follow_finished_pictures", { project_directory: projectDirectory, node });
    },
    stopFollowingFinishedPictures: async (projectDirectory, node) => {
      await invokeTatolabCommand("stop_following_finished_pictures", { project_directory: projectDirectory, node });
    },
    onPicturesFinished: (listener) => tatolabElectronBridge.onPicturesFinished(listener),
    readAProjectTick: (projectDirectory, tick) => invokeTatolabCommand("read_a_project_tick", { project_directory: projectDirectory, tick }),
    readThePastHour: (projectDirectory, asked) => invokeTatolabCommand("read_the_past_hour", { project_directory: projectDirectory, asked }),
    listAudioCaptureDevices: () => invokeTatolabCommand("list_audio_capture_devices", undefined),
    listVideoCaptureDevices: () => invokeTatolabCommand("list_video_capture_devices", undefined),
    relocateAssetInTheOpenProject: async (asset, toPath) => {
      await invokeTatolabCommand("relocate_asset_in_the_open_project", { asset, to_path: toPath });
    },
    deleteAssetFromTheOpenProject: async (asset) => {
      await invokeTatolabCommand("delete_asset_from_the_open_project", { asset });
    },
    setNodeTypeGroupInTheOpenProject: async (nodeType, group) => {
      await invokeTatolabCommand("set_node_type_group_in_the_open_project", { node_type: nodeType, group });
    },
    setOpenProjectTimeHeld: async (held) => {
      await invokeTatolabCommand("set_open_project_time_held", { held });
    },
    listExternalControlsOfTheOpenProject: () => invokeTatolabCommand("list_external_controls_of_the_open_project", undefined),
    learnAnExternalControl: () => invokeTatolabCommand("learn_an_external_control", undefined),
    changeTheExternalControlsOfTheOpenProject: async (change) => {
      await invokeTatolabCommand("change_the_external_controls_of_the_open_project", change);
    },
    reportAKeyToTheOpenProject: async (key, position) => {
      await invokeTatolabCommand("report_a_key_to_the_open_project", { key, position });
    },
    setRemoteEventsOfTheOpenProject: (asked) => invokeTatolabCommand("set_remote_events_of_the_open_project", asked),
    listColorSpacesOfTheOpenProject: () => invokeTatolabCommand("list_color_spaces_of_the_open_project", undefined),
    chooseOcioFileOfTheOpenProject: () => invokeTatolabCommand("choose_ocio_file_of_the_open_project", undefined),
    setOcioOfTheOpenProject: async (ocio) => {
      await invokeTatolabCommand("set_ocio_of_the_open_project", { ocio });
    },
    checkForTatolabAppUpdates: async () => {
      await invokeTatolabCommand("check_for_tatolab_app_updates", undefined);
    },
    takeTheNewerTatolabAppVersion: async () => {
      await invokeTatolabCommand("take_the_newer_tatolab_app_version", undefined);
    },
    answerTheAppUpdateAnnouncement: async (kind, version, answer) => {
      await invokeTatolabCommand("answer_the_app_update_announcement", { kind, version, answer });
    },
    removeProject: async (projectDirectory) => {
      await invokeTatolabCommand("remove_project", { project_directory: projectDirectory });
    },
    renameComp: async (compId, displayName) => {
      await invokeTatolabCommand("rename_comp", { comp: compId, display_name: displayName });
    },
    createCompInTheOpenProject: (displayName) => invokeTatolabCommand("create_comp_in_the_open_project", { display_name: displayName }),
    deleteComp: async (compId) => {
      await invokeTatolabCommand("delete_comp", { comp: compId });
    },
    openCompProjectFolder: async (compId) => {
      await invokeTatolabCommand("open_comp_project_folder", { comp: compId });
    },
    openTerminalAtCompProject: async (compId) => {
      await invokeTatolabCommand("open_terminal_at_comp_project", { comp: compId });
    },
    openProjectLogFolder: async (compId) => {
      await invokeTatolabCommand("open_project_log_folder", { comp: compId });
    },
    chooseCompProjectFolder: (chosenFor) => invokeTatolabCommand("choose_comp_project_folder", { chosen_for: chosenFor }),
    createCompProject: (folder) => invokeTatolabCommand("create_comp_project", { folder }),
    openCompProject: (folder) => invokeTatolabCommand("open_comp_project", { folder }),
    reloadProject: (projectDirectory, howMuch = "what_changed") => invokeTatolabCommand("reload_project", { project_directory: projectDirectory, from_scratch: howMuch === "from_scratch" }),
    describeProjectAction: (action) => invokeTatolabCommand("describe_project_action", { action }),
    cancelProjectAction: (action) => invokeTatolabCommand("cancel_project_action", { action }),
    describeRuntime: () => invokeTatolabCommand("describe_runtime", undefined),
    restartRuntime: async () => {
      await invokeTatolabCommand("restart_runtime", undefined);
    },
    openRuntimeLogFolder: async () => {
      await invokeTatolabCommand("open_runtime_log_folder", undefined);
    },
    setProjectFailureNotifications: async (enabled) => {
      await invokeTatolabCommand("set_project_failure_notifications", { enabled });
    },
    setDeveloperMode: async (enabled) => {
      await invokeTatolabCommand("set_developer_mode", { enabled });
    },
    dismissTheStudioWarningDialog: async (kind) => {
      await invokeTatolabCommand("dismiss_the_studio_warning_dialog", { kind });
    },
    openWhereTatoStudioCameraIsAllowed: async () => {
      await invokeTatolabCommand("open_where_tato_studio_camera_is_allowed", undefined);
    },
    setOpenTatolabAtLogin: async (enabled) => {
      await invokeTatolabCommand("set_open_tatolab_at_login", { enabled });
    },
    setTatolabAppUpdateChannel: async (channel) => {
      await invokeTatolabCommand("set_tatolab_app_update_channel", { channel });
    },
    onCompPageRequested: (listener) => tatolabElectronBridge.onCompPageRequested(listener),
    onProjectClosing: (listener) => tatolabElectronBridge.onProjectClosing(listener),
    showTheProjectsWindow: async () => {
      await invokeTatolabCommand("show_projects_window", undefined);
    },
    showTheMenusInTheSystemMenuBar: async (menus) => {
      await invokeTatolabCommand("show_menus_in_the_system_menu_bar", { menus });
    },
    onSystemMenuBarEntryChosen: (listener) => tatolabElectronBridge.onSystemMenuBarEntryChosen(listener),
    chooseProjectFolder: (chosenFor) => invokeTatolabCommand("choose_project_folder", { chosen_for: chosenFor }),
    readNewProjectDefaults: () => invokeTatolabCommand("read_new_project_defaults", undefined),
    chooseNewProjectLocation: (startingAt) => invokeTatolabCommand("choose_new_project_location", { starting_at: startingAt }),
    createNewProject: (name, location) => invokeTatolabCommand("create_new_project", { name, location }),
    readOpenProject: () => invokeTatolabCommand("read_open_project", undefined),
    popOutView: async (target) => {
      await invokeTatolabCommand("pop_out_view", { ...target });
    },
    readPoppedOutView: () => invokeTatolabCommand("read_popped_out_view", undefined),
    openModuleManagerWindow: async (asked) => {
      await invokeTatolabCommand("open_module_manager_window", asked);
    },
    readModuleManagerWorkspace: () => invokeTatolabCommand("read_module_manager_workspace", undefined),
    readModuleManagerSectionLastAsked: () => invokeTatolabCommand("read_module_manager_section_last_asked", undefined),
    onModuleManagerSectionAsked: (listener) => tatolabElectronBridge.onModuleManagerSectionAsked(listener),
    readPackageCatalog: () => invokeTatolabCommand("read_package_catalog", undefined),
    listWorkspaceDependencies: (checkForNewer) => invokeTatolabCommand("list_workspace_dependencies", { check_for_newer: checkForNewer }),
    chooseDependencySource: (sourceKind) => invokeTatolabCommand("choose_dependency_source", { source_kind: sourceKind }),
    addDependencyToTheWorkspace: (source) => invokeTatolabCommand("add_dependency_to_the_workspace", { source }),
    updateWorkspaceDependency: (project, overwriteEditedFiles) => invokeTatolabCommand("update_workspace_dependency", { project, overwrite_edited_files: overwriteEditedFiles }),
    importFromTheMarketplace: (name) => invokeTatolabCommand("import_from_the_marketplace", { name }),
    cancelMarketplaceImport: async (name) => {
      await invokeTatolabCommand("cancel_marketplace_import", { name });
    },
    onMarketplaceImportProgressed: (listener) => tatolabElectronBridge.onMarketplaceImportProgressed(listener),
    removeWorkspaceDependency: (project) => invokeTatolabCommand("remove_workspace_dependency", { project }),
    cloneMarketplaceSample: (name) => invokeTatolabCommand("clone_marketplace_sample", { name }),
    pathOfADroppedFile: (droppedFile) => tatolabElectronBridge.pathOfADroppedFile(droppedFile),
    readRecentProjects: () => invokeTatolabCommand("read_recent_projects", undefined),
    openRecentProject: async (folder) => {
      await invokeTatolabCommand("open_recent_project", { folder });
    },
    updateAndOpenRecentProject: async (folder, removeUnrecordedImportFolders) => {
      await invokeTatolabCommand("update_and_open_recent_project", { folder, remove_unrecorded_import_folders: removeUnrecordedImportFolders });
    },
    renameRecentProject: async (folder, name) => {
      await invokeTatolabCommand("rename_recent_project", { folder, name });
    },
    duplicateRecentProject: (folder) => invokeTatolabCommand("duplicate_recent_project", { folder }),
    removeRecentProject: async (folder) => {
      await invokeTatolabCommand("remove_recent_project", { folder });
    },
    deleteRecentProject: async (folder) => {
      await invokeTatolabCommand("delete_recent_project", { folder });
    },
    readRecentProjectCover: (folder) => invokeTatolabCommand("read_recent_project_cover", { folder }),
    setRecentProjectDescription: async (folder, description) => {
      await invokeTatolabCommand("set_recent_project_description", { folder, description });
    },
    chooseProjectCoverImage: () => invokeTatolabCommand("choose_project_cover_image", undefined),
    setRecentProjectCover: async (folder, image) => {
      await invokeTatolabCommand("set_recent_project_cover", { folder, image });
    },
    chooseProjectArchiveToImport: () => invokeTatolabCommand("choose_project_archive_to_import", undefined),
    importProjectArchive: (archive, name, location) => invokeTatolabCommand("import_project_archive", { archive, name, location }),
    onOpenProjectChanged: (listener) => tatolabElectronBridge.onOpenProjectChanged(listener),
    readOpenProjectTransactions: () => invokeTatolabCommand("read_open_project_transactions", undefined),
    onProjectTransactionsChanged: (listener) => tatolabElectronBridge.onProjectTransactionsChanged(listener),
    onProjectFilesChanged: (listener) => tatolabElectronBridge.onProjectFilesChanged(listener),
    onProjectNodeTypesChanged: (listener) => tatolabElectronBridge.onProjectNodeTypesChanged(listener),
    settleThePendingChangeOfTheOpenProject: (change, settling) => invokeTatolabCommand("settle_the_pending_change_of_the_open_project", { change, settling }),
    showTheOpenProjectBeforeAChange: (change) => invokeTatolabCommand("show_the_open_project_before_a_change", { change }),
    stopShowingTheOpenProjectBeforeAChange: async (change) => {
      await invokeTatolabCommand("stop_showing_the_open_project_before_a_change", { change });
    },
    undoInTheOpenProject: (author) => invokeTatolabCommand("undo_in_the_open_project", { author }),
    transactInTheOpenProject: (operations, mode, idempotencyKey) => invokeTatolabCommand("transact_in_the_open_project", { operations, mode, idempotency_key: idempotencyKey }),
    checkLinkCandidatesInTheOpenProject: (request) => invokeTatolabCommand("check_link_candidates_in_the_open_project", request),
    readThePersonEditingInStudio: () => invokeTatolabCommand("read_the_person_editing_in_studio", undefined),
    redoInTheOpenProject: (author) => invokeTatolabCommand("redo_in_the_open_project", { author }),
    onTatolabStatusChanged: async (listener) => tatolabElectronBridge.onTatolabStatusChanged(listener),
    readProjectFile: (file) => invokeTatolabCommand("read_project_file", { file }),
    saveProjectFile: (file, text, basedOnVersion) => invokeTatolabCommand("save_project_file", { file, text, based_on_version: basedOnVersion }),
    createNodeFile: (file, startingPoint) => invokeTatolabCommand("create_node_file", { file, starting_point: startingPoint }),
    checkProjectFile: (file) => invokeTatolabCommand("check_project_file", { file }),
    listProjectFiles: (projectFolder) => invokeTatolabCommand("list_project_files", { project_folder: projectFolder }),
    startPythonLanguageServer: async (projectFolder) => (await invokeTatolabCommand("start_python_language_server", { project_folder: projectFolder })).session,
    sendToPythonLanguageServer: async (session, message) => {
      await invokeTatolabCommand("send_to_python_language_server", { session, message });
    },
    stopPythonLanguageServer: async (session) => {
      await invokeTatolabCommand("stop_python_language_server", { session });
    },
    onPythonLanguageServerEvent: (listener) => tatolabElectronBridge.onPythonLanguageServerEvent(listener),
    listStudioViewsOfTheOpenProject: () => invokeTatolabCommand("list_studio_views_of_the_open_project", undefined),
    listNodeUiElements: () => invokeTatolabCommand("list_node_ui_elements", undefined),
    openPortViewer: async (target) => (await invokeTatolabCommand("open_port_viewer", target)).port_viewer,
    closePortViewer: async (portViewer) => {
      await invokeTatolabCommand("close_port_viewer", { port_viewer: portViewer });
    },
    tellTheAppPicturePixelsWereTaken: async (portViewer) => {
      await invokeTatolabCommand("port_viewer_picture_pixels_taken", { port_viewer: portViewer });
    },
    tellTheAppThePortViewersWindowIsOnScreen: async (isOnScreen) => {
      await invokeTatolabCommand("port_viewers_window_on_screen", { is_on_screen: isOnScreen });
    },
    reportPortViewerPresentation: async (presentation) => (await invokeTatolabCommand("report_port_viewer_presentation", presentation)).beat,
    onPortViewerEvent: (listener) => tatolabElectronBridge.onPortViewerEvent(listener),
    onPortViewerImageFrame: (listener) =>
      tatolabElectronBridge.onPortViewerImageFrame((videoFrame, frameFacts) => {
        if (videoFrame instanceof VideoFrame) listener(videoFrame, frameFacts);
        else videoFrame.close();
      }),
  };
}
