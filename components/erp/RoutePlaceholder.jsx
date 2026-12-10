import { requirePage } from '@/lib/erp/auth/page-guard';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';

export default async function RoutePlaceholder({ title, path, project }) {
  await requirePage(path, project);
  const isLogin = path === '/login';
  const Container = isLogin ? 'main' : 'section';

  return (
    <Container
      aria-label={title}
      className={
        isLogin
          ? "mx-auto flex min-h-screen max-w-5xl items-center justify-center p-6"
          : "erp-v2-placeholder"
      }
    >
      <Card className={isLogin ? "w-full max-w-xl" : "w-full"}>
        <CardHeader>
          <CardTitle>{title}</CardTitle>
          <CardDescription>
            SKYDIO ERP V2.0
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Route: {path}
          </p>
          <p className="text-sm font-medium">
            Development placeholder
          </p>
          <p className="text-sm text-muted-foreground">
            Business data integration is pending.
          </p>
        </CardContent>
      </Card>
    </Container>
  );
}
