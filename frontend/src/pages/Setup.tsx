import { observer } from "mobx-react-lite";
import { Navigate } from "react-router-dom";
import { Onboarding } from "@/layouts/Onboarding";

import { Button } from "@/components/ui/button.tsx";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card.tsx";
import { Input } from "@/components/ui/input.tsx";
import { useContext } from "react";
import { StoreContext } from "@/store/storeContext.ts";
import z from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";

const formSchema = z
  .object({
    password: z
      .string()
      .max(256)
      .min(12, { message: "Password must be at least 12 characters." }),
    confirm_password: z
      .string()
      .max(256)
      .min(12, {
        message: "Password confirmation must be at least 12 characters.",
      }),
  })
  .refine(
    (data: { password: string; confirm_password: string }) => {
      return data.password === data.confirm_password;
    },
    {
      message: "Passwords do not match.",
      path: ["confirm_password"],
    },
  );

export const Setup = observer(() => {
  const store = useContext(StoreContext);

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      password: "",
      confirm_password: "",
    },
  });

  if (store.authState === "authenticated")
    return <Navigate to="/setup/integrations" replace />;
  if (store.authState !== "setup") return <Navigate to="/login" replace />;

  return (
    <Onboarding currentStepIndex={0}>
      <Card>
        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(store.setupPassword)}
            className="space-y-8"
          >
            <CardHeader>
              <CardTitle className="text-lg">Set your password</CardTitle>
              <CardDescription>Use at least 12 characters.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <div className="flex flex-col gap-3">
                <FormField
                  control={form.control}
                  name="password"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Password</FormLabel>
                      <FormControl>
                        <Input
                          type="password"
                          autoComplete="new-password"
                          placeholder="Password"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <div className="flex flex-col gap-3">
                <FormField
                  control={form.control}
                  name="confirm_password"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Confirm Password</FormLabel>
                      <FormControl>
                        <Input
                          type="password"
                          autoComplete="new-password"
                          placeholder="Confirm Password"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            </CardContent>
            <CardFooter>
              <Button
                type="submit"
                className="w-full"
                disabled={form.formState.isSubmitting}
              >
                {form.formState.isSubmitting && <Spinner />}
                Set password
              </Button>
            </CardFooter>
          </form>
        </Form>
      </Card>
    </Onboarding>
  );
});
