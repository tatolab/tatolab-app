import { startTheCoreView } from "../shared/core_view_page";
import { SceneView } from "./scene_view";

startTheCoreView((connection) => <SceneView connection={connection} />);
