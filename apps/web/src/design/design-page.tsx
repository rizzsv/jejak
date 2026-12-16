/**
 * Internal style guide at /design (RIZ-77): tokens and components in one place, for checking
 * consistency and for the anti AI slop review. Dev and preview builds only (see routes/design.tsx).
 *
 * The copy here is for the team, not for users, so it is kept in this file instead of strings.ts;
 * that keeps it out of the production bundle together with the page.
 */
import {
  CircleAlert,
  CircleCheck,
  FolderOpen,
  Info,
  Moon,
  Plus,
  Sun,
  TriangleAlert,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useState } from "react";
import type { ReactNode } from "react";
import { toast } from "sonner";
import { EmptyState } from "@/components/empty-state";
import { ErrorState } from "@/components/error-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Avatar, ColorDot, Kbd, Skeleton, Tooltip } from "@/components/ui/misc";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/cn";
import { useTheme } from "@/theme";
import { Icon } from "@/components/ui/icon";

const COLOR_TOKENS = [
  ["background", "bg-background"],
  ["foreground", "bg-foreground"],
  ["surface", "bg-surface"],
  ["muted", "bg-muted"],
  ["muted-foreground", "bg-muted-foreground"],
  ["border", "bg-border"],
  ["input", "bg-input"],
  ["primary", "bg-primary"],
  ["primary-foreground", "bg-primary-foreground"],
  ["secondary", "bg-secondary"],
  ["accent", "bg-accent"],
  ["accent-foreground", "bg-accent-foreground"],
  ["destructive", "bg-destructive"],
  ["destructive-subtle", "bg-destructive-subtle"],
  ["success", "bg-success"],
  ["success-subtle", "bg-success-subtle"],
  ["warning", "bg-warning"],
  ["warning-subtle", "bg-warning-subtle"],
  ["info", "bg-info"],
  ["info-subtle", "bg-info-subtle"],
  ["ring", "bg-ring"],
] as const;

const TAGS = ["slate", "teal", "amber", "rose", "green", "sky", "orange", "pink"] as const;

const STATUS: { name: string; icon: LucideIcon; box: string; text: string; sample: string }[] = [
  {
    name: "info",
    icon: Info,
    box: "bg-info-subtle",
    text: "text-info",
    sample: "Terakhir kamu di sini: validasi stok.",
  },
  {
    name: "success",
    icon: CircleCheck,
    box: "bg-success-subtle",
    text: "text-success",
    sample: "Progress tersimpan.",
  },
  {
    name: "warning",
    icon: TriangleAlert,
    box: "bg-warning-subtle",
    text: "text-warning",
    sample: "Terlalu banyak percobaan. Coba lagi dalam 2 menit.",
  },
  {
    name: "destructive",
    icon: CircleAlert,
    box: "bg-destructive-subtle",
    text: "text-destructive",
    sample: "Link masuk sudah kedaluwarsa.",
  },
];

const TYPE_SCALE = [
  ["text-3xl", "30 / 36", "Judul dokumen (H1)", "text-3xl font-semibold"],
  ["text-2xl", "24 / 32", "Subjudul dokumen (H2)", "text-2xl font-semibold"],
  ["text-xl", "20 / 28", "War Tiket & Flash Sale", "text-xl font-semibold"],
  ["text-lg", "16 / 24", "Isi dokumen dibaca dengan nyaman di 16 px.", "text-lg"],
  ["text-base", "14 / 20", "Validasi stok sebelum checkout", "text-base"],
  ["text-sm", "13 / 20", "Commit terakhir 2 hari yang lalu", "text-sm text-muted-foreground"],
  ["text-xs", "12 / 16", "WTK-12", "font-mono text-xs text-muted-foreground"],
] as const;

const SPACING = [
  ["1", "4px", "w-1"],
  ["2", "8px", "w-2"],
  ["3", "12px", "w-3"],
  ["4", "16px", "w-4"],
  ["6", "24px", "w-6"],
  ["8", "32px", "w-8"],
  ["12", "48px", "w-12"],
] as const;

export function DesignPage() {
  const { theme, setTheme } = useTheme();
  const [day, setDay] = useState<Date | undefined>(new Date());
  const [sheetOpen, setSheetOpen] = useState(false);
  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-12 px-4 py-8 md:px-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold">Jejak style guide</h1>
          <p className="text-sm text-muted-foreground">
            Internal, dev and preview only. Source: apps/web/src/styles/app.css, docs/design.
          </p>
        </div>
        <div className="flex gap-2" role="group" aria-label="Theme">
          <Button
            variant={theme === "light" ? "primary" : "secondary"}
            size="sm"
            aria-pressed={theme === "light"}
            onClick={() => {
              setTheme("light");
            }}
          >
            <Icon icon={Sun} />
            Light
          </Button>
          <Button
            variant={theme === "dark" ? "primary" : "secondary"}
            size="sm"
            aria-pressed={theme === "dark"}
            onClick={() => {
              setTheme("dark");
            }}
          >
            <Icon icon={Moon} />
            Dark
          </Button>
        </div>
      </header>

      <Section
        title="Color tokens"
        note="Both modes side by side; the page theme above switches everything else."
      >
        <div className="grid gap-4 md:grid-cols-2">
          <Palette label="Light" className="light" />
          <Palette label="Dark" className="dark" />
        </div>
      </Section>

      <Section title="Status colors" note="Always with an icon and words, never color alone.">
        <div className="grid gap-3 md:grid-cols-2">
          {STATUS.map((status) => (
            <div
              key={status.name}
              className={cn("flex items-center gap-2 rounded-md px-3 py-2", status.box)}
            >
              <status.icon className={cn("size-4", status.text)} aria-hidden="true" />
              <span className={cn("text-sm", status.text)}>{status.sample}</span>
              <span className="ml-auto font-mono text-xs text-muted-foreground">{status.name}</span>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Project and label colors">
        <div className="flex flex-wrap gap-4">
          {TAGS.map((tag) => (
            <span key={tag} className="flex items-center gap-2 text-sm">
              <ColorDot color={tag} className="size-3" />
              {tag}
            </span>
          ))}
        </div>
      </Section>

      <Section
        title="Typography"
        note="Inter for UI and documents, JetBrains Mono for IDs and code. Weights 400 / 500 / 600."
      >
        <div className="flex flex-col divide-y divide-border rounded-lg border border-border">
          {TYPE_SCALE.map(([token, size, sample, className]) => (
            <div key={token} className="flex items-baseline gap-4 px-4 py-3">
              <span className="w-1/4 shrink-0 font-mono text-xs text-muted-foreground">
                {token} {size}
              </span>
              <span className={className}>{sample}</span>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Spacing, radius and elevation">
        <div className="flex flex-col gap-2">
          {SPACING.map(([step, px, width]) => (
            <div key={step} className="flex items-center gap-4">
              <span className="w-1/4 shrink-0 font-mono text-xs text-muted-foreground">
                {step} = {px}
              </span>
              <span className={cn("h-3 rounded-md bg-primary", width)} />
            </div>
          ))}
        </div>
        <div className="flex flex-wrap gap-6">
          <Sample label="rounded-md 6px">
            <div className="size-12 rounded-md border border-border bg-surface" />
          </Sample>
          <Sample label="rounded-lg 8px">
            <div className="size-12 rounded-lg border border-border bg-surface" />
          </Sample>
          <Sample label="shadow-sm">
            <div className="size-12 rounded-md bg-background shadow-sm" />
          </Sample>
          <Sample label="shadow-md (floating only)">
            <div className="size-12 rounded-lg bg-background shadow-md" />
          </Sample>
        </div>
      </Section>

      <Section title="Button" note="Hover and focus are live: point at or Tab to them.">
        <div className="flex flex-wrap items-center gap-3">
          <Button>Commit progress</Button>
          <Button variant="secondary">Batal</Button>
          <Button variant="ghost">Lihat semua</Button>
          <Button variant="destructive">Hapus project</Button>
          <Button size="sm">Small</Button>
          <Tooltip content="Tambah card" side="top">
            <Button size="icon" variant="ghost" aria-label="Tambah card">
              <Icon icon={Plus} />
            </Button>
          </Tooltip>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button disabled>Disabled</Button>
          <Button variant="secondary" disabled>
            Disabled
          </Button>
          <Button loading>Menyimpan</Button>
        </div>
      </Section>

      <Section title="Input and label">
        <div className="grid gap-6 md:grid-cols-3">
          <div className="flex flex-col gap-2">
            <Label htmlFor="design-default">Default</Label>
            <Input id="design-default" placeholder="nama@contoh.com" />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="design-disabled">Disabled</Label>
            <Input id="design-disabled" disabled value="tidak bisa diubah" readOnly />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="design-error">Error</Label>
            <Input
              id="design-error"
              aria-invalid="true"
              aria-describedby="design-error-message"
              defaultValue="bukan-email"
            />
            <p id="design-error-message" className="text-sm text-destructive">
              Format email belum benar. Contoh: nama@contoh.com
            </p>
          </div>
        </div>
      </Section>

      <Section
        title="Form controls"
        note="Textarea grows to 176px then scrolls; Select, Checkbox and Calendar work by keyboard."
      >
        <div className="grid gap-6 md:grid-cols-2">
          <div className="flex flex-col gap-2">
            <Label htmlFor="design-textarea">Textarea</Label>
            <Textarea id="design-textarea" placeholder="Apa yang selesai hari ini?" />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="design-select">Select</Label>
            <Select defaultValue="high">
              <SelectTrigger id="design-select">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Tanpa prioritas</SelectItem>
                <SelectItem value="low">Rendah</SelectItem>
                <SelectItem value="medium">Sedang</SelectItem>
                <SelectItem value="high">Tinggi</SelectItem>
              </SelectContent>
            </Select>
            <div className="flex items-center gap-2 pt-2">
              <Checkbox id="design-checkbox" defaultChecked />
              <Label htmlFor="design-checkbox">Checkbox: tulis test token</Label>
            </div>
          </div>
          <Sample label="Calendar (id-ID, Monday first)">
            <div className="rounded-lg border border-border">
              <Calendar mode="single" selected={day} onSelect={setDay} />
            </div>
          </Sample>
          <Sample label="ScrollArea (keyboard: focus, then arrows)">
            <ScrollArea
              label="Contoh daftar panjang"
              className="h-textarea w-sidebar rounded-md border border-border"
            >
              <ul className="flex flex-col gap-1 p-3">
                {Array.from({ length: 20 }, (_, index) => (
                  <li key={index} className="font-mono text-sm">
                    WTK-{index + 1}
                  </li>
                ))}
              </ul>
            </ScrollArea>
          </Sample>
        </div>
      </Section>

      <Section title="Tabs, badges and separator">
        <Tabs defaultValue="prd">
          <TabsList aria-label="Jenis dokumen">
            <TabsTrigger value="prd">PRD</TabsTrigger>
            <TabsTrigger value="erd">ERD</TabsTrigger>
            <TabsTrigger value="doc">Docs</TabsTrigger>
          </TabsList>
          <TabsContent value="prd" className="pt-3 text-sm text-muted-foreground">
            Tab PRD aktif.
          </TabsContent>
          <TabsContent value="erd" className="pt-3 text-sm text-muted-foreground">
            Tab ERD aktif.
          </TabsContent>
          <TabsContent value="doc" className="pt-3 text-sm text-muted-foreground">
            Tab Docs aktif.
          </TabsContent>
        </Tabs>
        <div className="flex flex-wrap items-center gap-2">
          <Badge>neutral</Badge>
          <Badge variant="outline">outline</Badge>
          <Badge variant="info">info</Badge>
          <Badge variant="warning">warning</Badge>
          <Badge variant="destructive">destructive</Badge>
        </div>
        <Separator />
        <p className="text-sm text-muted-foreground">Separator: 1px border token.</p>
      </Section>

      <Section title="Overlays">
        <div className="flex flex-wrap items-center gap-3">
          <Dialog>
            <DialogTrigger asChild>
              <Button variant="secondary">Open dialog</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogTitle className="text-xl font-semibold">Commit progress</DialogTitle>
              <DialogDescription className="text-sm text-muted-foreground">
                Dialog: 8px radius, shadow-md, 200ms open, Esc closes, focus returns to the trigger.
              </DialogDescription>
            </DialogContent>
          </Dialog>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="secondary">Open menu</Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuLabel>Project</DropdownMenuLabel>
              <DropdownMenuItem>Ubah nama</DropdownMenuItem>
              <DropdownMenuItem>Arsipkan</DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem>Hapus</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="secondary">Open popover</Button>
            </PopoverTrigger>
            <PopoverContent className="flex flex-col gap-2 p-3 text-sm">
              Popover: 280px, 8px radius, shadow-md, Esc closes.
            </PopoverContent>
          </Popover>
          <Button
            variant="secondary"
            onClick={() => {
              setSheetOpen(true);
            }}
          >
            Open sheet
          </Button>
          <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
            <SheetContent className="p-4">
              <SheetTitle className="text-base font-semibold">Sheet</SheetTitle>
              <SheetDescription className="text-sm text-muted-foreground">
                Navigation drawer: 280px from the left, focus trapped, Esc closes.
              </SheetDescription>
            </SheetContent>
          </Sheet>
          <Button
            variant="secondary"
            onClick={() => {
              toast.success("Progress tersimpan");
            }}
          >
            Show toast (Sonner)
          </Button>
        </div>
        <div className="w-full max-w-md rounded-lg border border-border">
          <Command label="Contoh command">
            <CommandInput placeholder="Cari project atau perintah" />
            <CommandList>
              <CommandEmpty>Tidak ada yang cocok.</CommandEmpty>
              <CommandGroup heading="Project">
                <CommandItem>Jejak</CommandItem>
                <CommandItem>War Tiket &amp; Flash Sale</CommandItem>
              </CommandGroup>
            </CommandList>
          </Command>
        </div>
      </Section>

      <Section title="Small parts">
        <div className="flex flex-wrap items-center gap-6">
          <Sample label="Kbd">
            <span className="flex gap-1">
              <Kbd>Ctrl</Kbd>
              <Kbd>K</Kbd>
            </span>
          </Sample>
          <Sample label="Avatar">
            <Avatar src={null} name="Rina Putri" />
          </Sample>
          <Sample label="Skeleton">
            <div className="flex w-sidebar flex-col gap-2">
              <Skeleton className="h-4" />
              <Skeleton className="h-4 w-1/2" />
            </div>
          </Sample>
        </div>
      </Section>

      <Section
        title="Empty and error states"
        note="Empty state: icon, one sentence, at most one action that really exists."
      >
        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-lg border border-border">
            <EmptyState
              icon={FolderOpen}
              title="Belum ada card"
              body="Belum ada card di kolom ini."
              action={
                <Button size="sm">
                  <Icon icon={Plus} />
                  Tambah card
                </Button>
              }
            />
          </div>
          <div className="flex items-center justify-center rounded-lg border border-border p-6">
            <ErrorState message="Project gagal dimuat." onRetry={() => undefined} />
          </div>
        </div>
      </Section>
    </main>
  );
}

function Section({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-col gap-1 border-b border-border pb-2">
        <h2 className="text-lg font-semibold">{title}</h2>
        {note ? <p className="text-sm text-muted-foreground">{note}</p> : null}
      </div>
      {children}
    </section>
  );
}

function Sample({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-2">
      {children}
      <span className="font-mono text-xs text-muted-foreground">{label}</span>
    </div>
  );
}

function Palette({ label, className }: { label: string; className: string }) {
  return (
    <div
      className={cn(
        className,
        "flex flex-col gap-3 rounded-lg border border-border bg-background p-4 text-foreground",
      )}
    >
      <h3 className="text-base font-medium">{label}</h3>
      <ul className="grid grid-cols-2 gap-2">
        {COLOR_TOKENS.map(([name, swatch]) => (
          <li key={name} className="flex items-center gap-2">
            <span
              className={cn("size-6 shrink-0 rounded-md border border-border", swatch)}
              aria-hidden="true"
            />
            <span className="truncate font-mono text-xs">{name}</span>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <Button size="sm">Primary</Button>
        <Button size="sm" variant="secondary">
          Secondary
        </Button>
        <span className="rounded-md bg-accent px-2 py-1 text-sm text-accent-foreground">
          Selected item
        </span>
      </div>
    </div>
  );
}
