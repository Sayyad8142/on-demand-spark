import { WorkerUpdateScreen } from "@/components/WorkerUpdateScreen";

interface Props { installedBuild: number; minBuild: number | null; storeUrl?: string; onDismiss?: () => void }

const ForceUpdateScreen = (props: Props) => <WorkerUpdateScreen mandatory storeUrl={props.storeUrl} onDismiss={props.onDismiss} />;

export default ForceUpdateScreen;
