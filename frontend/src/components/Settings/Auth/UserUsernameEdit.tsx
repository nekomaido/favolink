import { useContext } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import z from 'zod';
import { Button } from '@/components/ui/button';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { StoreContext } from '@/store/storeContext';

const formSchema = z.object({
  current: z.string().min(1),
  username: z
    .string()
    .min(2, { message: 'Username must be at least 2 characters.' })
    .max(30, { message: 'Username must be at most 30 characters.' }),
});

export function UserUsernameEdit() {
  const store = useContext(StoreContext);
  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: { current: '', username: store.user.username ?? '' },
  });

  const submit = async (values: z.infer<typeof formSchema>) => {
    if (await store.updateUsername(values)) {
      form.reset({ username: values.username, current: '' });
    }
  };

  return (
    <Form {...form}>
      <form aria-label="Change username" onSubmit={form.handleSubmit(submit)} className="grid gap-4">
        <h3 className="font-semibold tracking-tight">Change username</h3>
        <div className="grid items-start gap-4 md:grid-cols-2">
          <FormField
            control={form.control}
            name="username"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Username</FormLabel>
                <FormControl>
                  <Input type="text" autoComplete="username" required {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="current"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Current password</FormLabel>
                <FormControl>
                  <Input type="password" autoComplete="current-password" required {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
        <Button type="submit" variant="outline" className="justify-self-end" disabled={form.formState.isSubmitting}>
          {form.formState.isSubmitting && <Spinner />}
          Update username
        </Button>
      </form>
    </Form>
  );
}
