//? Logo tile — app logo in a white rounded card (Welcome and Auth screens)
import { Image } from "expo-image";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { colors } from "@/constants/theme";

type LogoTileProps = {
  size?: number;
  style?: StyleProp<ViewStyle>;
};

export default function LogoTile({ size = 96, style }: LogoTileProps) {
  const logoSize = Math.round(size * 0.86);
  return (
    <View
      style={[
        styles.tile,
        { width: size, height: size, borderRadius: Math.round(size * 0.24) },
        style,
      ]}
    >
      <Image
        source={require("../../../assets/images/logo.png")}
        style={{ width: logoSize, height: logoSize }}
        contentFit="contain"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  tile: {
    alignSelf: "center",
    backgroundColor: colors.neutral.card,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: colors.primary,
    shadowOpacity: 0.12,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
});
