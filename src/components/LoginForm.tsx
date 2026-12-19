import { useState, type SubmitEvent } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";

export default function LoginForm({ next }: { next: string }) {
  const [token, setToken] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(
    event: SubmitEvent<HTMLFormElement>,
  ): Promise<void> {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const response = await fetch("/api/auth/static-token/sign-in", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token }),
      });
      if (!response.ok) {
        setToken("");
        setError(
          response.status === 401 ? "Invalid token." : "Unable to sign in.",
        );
        return;
      }
      setToken("");
      window.location.assign(next);
    } catch {
      setError("Unable to sign in.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form
      className="w-full max-w-sm"
      onSubmit={(event) => void handleSubmit(event)}
    >
      <Card>
        <CardHeader>
          <CardTitle className="text-2xl">wc</CardTitle>
          <CardDescription>
            Authenticate with the shared access token.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <label
            className="block space-y-1.5 text-sm font-medium"
            htmlFor="token"
          >
            <span>Access token</span>
            <Input
              id="token"
              name="token"
              type="password"
              value={token}
              onChange={(event) => setToken(event.target.value)}
              required
              autoFocus
              autoComplete="off"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              disabled={submitting}
              aria-invalid={error ? "true" : undefined}
            />
          </label>
          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
        </CardContent>
        <CardFooter>
          <Button type="submit" className="w-full" disabled={submitting}>
            {submitting ? "Signing in…" : "Sign in"}
          </Button>
        </CardFooter>
      </Card>
    </form>
  );
}
