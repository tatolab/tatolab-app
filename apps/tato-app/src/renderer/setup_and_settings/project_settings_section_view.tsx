import { useEffect, useState } from "react";
import { ActionButton } from "@tatolab/tato-app-view-sdk/design_system/action_button";
import { RefusalLine } from "@tatolab/tato-app-view-sdk/design_system/refusal_line";
import { SettingsGroup, SettingsMachineWords, SettingsRow, SettingsSectionExplanation } from "@tatolab/tato-app-view-sdk/design_system/settings_rows";
import { describeBackendRejection, type TatolabBackend } from "../backend/tatolab_backend";
import { presentProjectOcio, projectOcioChangeRefusalLead, type ProjectOcioChange, type ProjectOcioReading } from "../presentation/project_ocio_presentation";
import { transactionsHolding } from "@tatolab/tato-app-view-sdk/studio_readings";
import { useTatolabWindowEnvironment } from "./tatolab_window_context";
import { presentRecentProjectCards, type RecentProjectCardPresentation } from "../presentation/projects_presentation";
import { ProjectDetailsFieldsView } from "../studio_shell/project_details_panel_view";
import type { ProjectsSources } from "../studio_shell/projects_view";

/** What Settings' Project section reads the open project from and changes it through, each rejecting in the runtime's own words. */
export type ProjectSettingsSources = Pick<
  ProjectsSources,
  "readRecentProjects" | "readARecentProjectCover" | "renameARecentProject" | "setARecentProjectDescription" | "chooseAProjectCoverImage" | "setARecentProjectCover"
>;

/** The open project as Settings reads it: its card and the image it is shown by, or why it could not be read. */
type OpenProjectSettingsReading =
  | { kind: "reading" }
  | { kind: "read"; card: RecentProjectCardPresentation; coverImageUrl: string | null }
  | { kind: "not_among_the_recent_projects" }
  | { kind: "unread"; because: string };

/** The open project at `projectFolder` read again each time `timesTheProjectChanged` moves on. */
function useOpenProjectSettingsReading(projectFolder: string, projectSettingsSources: ProjectSettingsSources, timesTheProjectChanged: number): OpenProjectSettingsReading {
  const [reading, setReading] = useState<OpenProjectSettingsReading>({ kind: "reading" });
  useEffect(() => {
    let isStillShown = true;
    const readTheOpenProject = async (): Promise<OpenProjectSettingsReading> => {
      const recentProjects = await projectSettingsSources.readRecentProjects();
      const openRecentProject = recentProjects.filter((recentProject) => recentProject.folder === projectFolder);
      const card = presentRecentProjectCards(openRecentProject, Date.now(), "")[0];
      if (card === undefined) return { kind: "not_among_the_recent_projects" };
      const coverImageUrl = card.hasAChosenCover ? await projectSettingsSources.readARecentProjectCover(projectFolder).catch(() => null) : null;
      return { kind: "read", card, coverImageUrl };
    };
    readTheOpenProject().then(
      (readingNow) => isStillShown && setReading(readingNow),
      (rejection: unknown) => isStillShown && setReading({ kind: "unread", because: describeBackendRejection(rejection) }),
    );
    return () => {
      isStillShown = false;
    };
  }, [projectFolder, projectSettingsSources, timesTheProjectChanged]);
  return reading;
}

function OpenProjectSettings({ projectFolder, projectSettingsSources }: { projectFolder: string; projectSettingsSources: ProjectSettingsSources }) {
  const [timesTheProjectChanged, setTimesTheProjectChanged] = useState(0);
  const reading = useOpenProjectSettingsReading(projectFolder, projectSettingsSources, timesTheProjectChanged);
  switch (reading.kind) {
    case "reading":
      return null;
    case "unread":
      return <RefusalLine lead="The project couldn't be read:" words={reading.because} />;
    case "not_among_the_recent_projects":
      return <SettingsSectionExplanation>Studio has no record of the open project among its projects, so it has no details to change.</SettingsSectionExplanation>;
    case "read":
      return (
        <ProjectDetailsFieldsView
          card={reading.card}
          coverImageUrl={reading.coverImageUrl}
          projectDetailsSources={projectSettingsSources}
          onTheProjectChanged={() => setTimesTheProjectChanged((timesBefore) => timesBefore + 1)}
        />
      );
  }
}

/** What Settings' Project section reads the open project's OCIO config through and changes it through, each rejecting in Studio's or the runtime's own words. */
type ProjectOcioSources = Pick<TatolabBackend, "listColorSpacesOfTheOpenProject" | "chooseOcioFileOfTheOpenProject" | "setOcioOfTheOpenProject" | "onProjectTransactionsChanged">;

/** The open project's OCIO config, listed at once, again each time `timesChanged` moves on, and again each time its history names another config, as an Undo of one. */
function useProjectOcioReading(ocioSources: ProjectOcioSources, timesChanged: number): ProjectOcioReading {
  const [reading, setReading] = useState<ProjectOcioReading>({ kind: "reading" });
  const [ocioChangesInTheHistory, setOcioChangesInTheHistory] = useState("");
  useEffect(() => ocioSources.onProjectTransactionsChanged((historyReading) => setOcioChangesInTheHistory(transactionsHolding(historyReading, "set_project_ocio"))), [ocioSources]);
  useEffect(() => {
    let isStillShown = true;
    ocioSources.listColorSpacesOfTheOpenProject().then(
      (listing) => isStillShown && setReading({ kind: "listed", listing }),
      (rejection: unknown) => isStillShown && setReading({ kind: "not_listed", because: describeBackendRejection(rejection) }),
    );
    return () => {
      isStillShown = false;
    };
  }, [ocioSources, timesChanged, ocioChangesInTheHistory]);
  return reading;
}

/** The OCIO config the open project takes its color from, what it offers, and the choice of a config file in the project, or going back to OCIO's ACES studio config. */
function ProjectOcioSettings() {
  const ocioSources: ProjectOcioSources = useTatolabWindowEnvironment().backend;
  const [timesChanged, setTimesChanged] = useState(0);
  const reading = useProjectOcioReading(ocioSources, timesChanged);
  const [changeRunning, setChangeRunning] = useState<ProjectOcioChange | null>(null);
  const [refusal, setRefusal] = useState<{ lead: string; words: string } | null>(null);
  const changeTheConfig = (change: ProjectOcioChange) => {
    if (changeRunning !== null) return;
    setChangeRunning(change);
    setRefusal(null);
    const configNamed = (ocio: string | null) => ocioSources.setOcioOfTheOpenProject(ocio).then(() => setTimesChanged((timesBefore) => timesBefore + 1));
    const changed = change === "choosing_a_file" ? ocioSources.chooseOcioFileOfTheOpenProject().then((chosen) => (chosen === null ? undefined : configNamed(chosen))) : configNamed(null);
    void changed.then(
      () => setChangeRunning(null),
      (rejection: unknown) => {
        setChangeRunning(null);
        setRefusal({ lead: projectOcioChangeRefusalLead(change), words: describeBackendRejection(rejection) });
      },
    );
  };
  const presented = presentProjectOcio(reading);
  return (
    <SettingsGroup
      title="Color"
      description="The OpenColorIO config every Color transform and Output transform in the project names its color spaces, displays, views and looks from."
      data-project-settings-group="color"
    >
      <SettingsRow
        label="OCIO config"
        description={
          presented.ocioName === null && presented.description === null ? undefined : (
            <>
              {presented.ocioName !== null && <SettingsMachineWords>{presented.ocioName}</SettingsMachineWords>}
              {presented.description !== null && <span className="block">{presented.description}</span>}
            </>
          )
        }
        refusal={refusal}
        data-settings-row="project-ocio"
        control={() => (
          <>
            {presented.offersTheStudioConfig && (
              <ActionButton appearance="quiet" isDisabled={changeRunning !== null} onPressed={() => changeTheConfig("going_back_to_the_studio_config")} data-project-ocio-action="use-the-studio-config">
                {changeRunning === "going_back_to_the_studio_config" ? "Changing…" : "Use ACES studio config"}
              </ActionButton>
            )}
            <ActionButton isDisabled={changeRunning !== null} onPressed={() => changeTheConfig("choosing_a_file")} data-project-ocio-action="choose-a-file">
              {changeRunning === "choosing_a_file" ? "Choosing…" : "Choose config file…"}
            </ActionButton>
          </>
        )}
      >
        {reading.kind === "not_listed" && <RefusalLine lead="The project's OCIO config couldn't be listed:" words={reading.because} />}
      </SettingsRow>
    </SettingsGroup>
  );
}

/** Settings' Project section: the open project's cover, name and description, as the Projects window's Project details changes them, and the OCIO config it takes its color from. */
export function ProjectSettingsSectionView({ openProjectFolder, projectSettingsSources }: { openProjectFolder: string; projectSettingsSources: ProjectSettingsSources }) {
  return (
    <>
      <SettingsSectionExplanation>The name, description and cover the Projects window shows the open project by, and the color its nodes work in.</SettingsSectionExplanation>
      <div className="max-w-md" data-project-settings={openProjectFolder}>
        <OpenProjectSettings key={openProjectFolder} projectFolder={openProjectFolder} projectSettingsSources={projectSettingsSources} />
      </div>
      <ProjectOcioSettings key={openProjectFolder} />
    </>
  );
}
