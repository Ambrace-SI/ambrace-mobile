import { routeGoogleSignIn } from "@/lib/api/auth";
import api from "@/lib/api/axios";

test("the Google token goes to the server in the body, never the address", async () => {
  const post = jest
    .spyOn(api, "post")
    .mockResolvedValue({ data: { username: "user-1" } });

  await expect(routeGoogleSignIn("google.id.token")).resolves.toEqual({
    username: "user-1",
  });
  expect(post).toHaveBeenCalledWith("/api/v1/auth/google", {
    id_token: "google.id.token",
  });
});
