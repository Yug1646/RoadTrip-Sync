//? Push notifications (Expo push) — sends arrival alerts to trip members.
import { and, eq, ne } from "drizzle-orm";
import { Expo } from "expo-server-sdk";
import { db } from "../../db/index.js";
import { users, vehicles } from "../../db/schema.js";

const expo = new Expo();

export const getUsernameById = async (userId: number): Promise<string> => {
  const [user] = await db
    .select({ username: users.username })
    .from(users)
    .where(eq(users.id, userId));
  return user?.username ?? "A member";
};

export const notifyTripArrival = async (
  tripId: number,
  tripName: string,
  arriverUserId: number,
  arriverName: string,
): Promise<void> => {
  const recipients = await db
    .select({ username: users.username, pushToken: users.pushToken })
    .from(vehicles)
    .innerJoin(users, eq(users.id, vehicles.driverId))
    .where(
      and(eq(vehicles.tripId, tripId), ne(vehicles.driverId, arriverUserId)),
    );

  const messages = recipients
    .filter((r) => r.pushToken && Expo.isExpoPushToken(r.pushToken))
    .map((r) => ({
      to: r.pushToken as string,
      title: `${arriverName} has arrived 🏁`,
      body: `${tripName}: ${arriverName} reached the destination.`,
      data: { tripId },
    }));

  if (messages.length === 0) return;
  const chunks = expo.chunkPushNotifications(messages);
  await Promise.all(chunks.map((c) => expo.sendPushNotificationsAsync(c)));
};
