//? Components & Styles
import MaterialIcons from "@expo/vector-icons/MaterialIcons";

//? Types
import type { TravelMode } from "@/types/trip";
import type { ComponentProps } from "react";

type MaterialIconName = ComponentProps<typeof MaterialIcons>["name"];

export type ModeOption = {
  value: TravelMode;
  label: string;
  subtitle: string;
  icon: MaterialIconName;
};

export const MODE_OPTIONS: ModeOption[] = [
  { value: "car", label: "Car", subtitle: "Group Ride", icon: "directions-car" },
  { value: "motorcycle", label: "Motorcycle", subtitle: "Two-wheel ride", icon: "two-wheeler" },
  { value: "public_transport", label: "Transit", subtitle: "Bus / Train", icon: "directions-bus" },
  { value: "walk", label: "Walk", subtitle: "On foot", icon: "directions-walk" },
  { value: "other", label: "Custom", subtitle: "Custom vehicle", icon: "tune" },
];
