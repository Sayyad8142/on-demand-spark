import { WorkerUpdateScreen } from "@/components/WorkerUpdateScreen";

interface Props { installedBuild: number; minBuild: number | null; storeUrl?: string }

const ForceUpdateScreen = (props: Props) => <WorkerUpdateScreen mandatory storeUrl={props.storeUrl} />;

export default ForceUpdateScreen;
