import { startTheCoreView } from "../shared/core_view_page";
import { PerformanceView } from "./performance_view";

startTheCoreView((connection) => <PerformanceView connection={connection} />);
