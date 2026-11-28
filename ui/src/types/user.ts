export type UserProfile = {
  userId: number;
  username: string;
  email: string;
};

export type UpdateProfilePayload = {
  username?: string;
  email?: string;
};
