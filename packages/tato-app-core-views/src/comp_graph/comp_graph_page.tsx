import { startTheCoreView } from "../shared/core_view_page";
import { CompGraphView } from "./comp_graph_view";

startTheCoreView((connection) => <CompGraphView connection={connection} />);
