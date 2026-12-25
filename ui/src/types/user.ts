export type UserProfile = {
  userId: number;
  username: string;
  email: string;
  createdAt?: string;
};

export type UpdateProfilePayload = {
  username?: string;
  email?: string;
};
