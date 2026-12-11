import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "@/theme";
import ServicesScreen from "./(more)/services";

/** Explore tab: the service catalogue. The `/services` route stays for existing links. */
export default function Explore() {
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  return <View style={{ flex: 1, paddingTop: insets.top, backgroundColor: colors.ground }}><ServicesScreen /></View>;
}
