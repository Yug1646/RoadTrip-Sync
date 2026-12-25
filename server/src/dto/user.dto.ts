export const toUserResponse = (user: {
  id: number;
  username: string;
  email: string;
  createdAt: Date;
}) => ({
  userId: user.id,
  username: user.username,
  email: user.email,
  createdAt: user.createdAt,
});

export const toUserProfileResponse = (user: {
  id: number;
  username: string;
  email: string;
  createdAt: Date;
}) => ({
  userId: user.id,
  username: user.username,
  email: user.email,
  createdAt: user.createdAt,
});