import type { Metadata } from "next";
import { FileText, Inbox, Users } from "lucide-react";

import { BrandMark } from "@/components/brand/brand-mark";
import { PageHeader } from "@/components/shared/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { DataList, ListRow } from "@/components/shared/list-row";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { FormField } from "@/components/shared/form-field";
import { StatCard } from "@/components/shared/stat-card";
import { VoiceInputDemo } from "@/components/shared/voice-input-demo";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

export const metadata: Metadata = {
  title: "Design System",
};

const COLOR_TOKENS = [
  { name: "background", className: "bg-background", text: "text-foreground" },
  { name: "card (surface)", className: "bg-card", text: "text-card-foreground" },
  { name: "primary", className: "bg-primary", text: "text-primary-foreground" },
  { name: "copper", className: "bg-copper", text: "text-copper-foreground" },
  { name: "success", className: "bg-success", text: "text-success-foreground" },
  {
    name: "success-strong (texto)",
    className: "bg-success-strong",
    text: "text-success-foreground",
  },
  { name: "warning", className: "bg-warning", text: "text-warning-foreground" },
  { name: "destructive", className: "bg-destructive", text: "text-destructive-foreground" },
  {
    name: "destructive-strong (texto)",
    className: "bg-destructive-strong",
    text: "text-destructive-foreground",
  },
  { name: "secondary", className: "bg-secondary", text: "text-secondary-foreground" },
  { name: "muted", className: "bg-muted", text: "text-muted-foreground" },
  { name: "accent", className: "bg-accent", text: "text-accent-foreground" },
  { name: "foreground", className: "bg-foreground", text: "text-background" },
  { name: "border", className: "bg-border", text: "text-foreground" },
];

export default function DesignSystemPage() {
  return (
    <main className="flex flex-col gap-8">
      <PageHeader
        title="Design System"
        description="Referência viva dos tokens, tipografia, primitivos e componentes compartilhados da plataforma (Etapa B — ADR-015). Rota interna autenticada, sem link na navegação principal."
        breadcrumb={<span>Documentação interna • Design System v1.0</span>}
        actions={
          <Button asChild variant="outline">
            <a href="/painel">Voltar ao painel</a>
          </Button>
        }
      />

      <SectionCard
        title="Cores e tokens semânticos"
        description="Use sempre os tokens (classes Tailwind derivadas das CSS variables). Nunca use hex em componentes."
      >
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {COLOR_TOKENS.map((token) => (
            <div
              key={token.name}
              className={`flex h-20 flex-col justify-between rounded-lg border border-border p-3 text-xs font-medium ${token.className} ${token.text}`}
            >
              <span className="font-mono">{token.name}</span>
            </div>
          ))}
        </div>
      </SectionCard>

      <SectionCard
        title="Tipografia"
        description="Geist para títulos e indicadores (font-display); Inter para texto (font-sans); Geist Mono para técnico (font-mono)."
      >
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <p className="font-display text-3xl font-semibold tracking-tight">
              Síndico Assistente IA
            </p>
            <p className="text-xs text-muted-foreground">font-display • text-3xl • semibold</p>
          </div>
          <div className="flex flex-col gap-1">
            <p className="font-display text-xl font-semibold tracking-tight">
              Título de seção em Geist
            </p>
            <p className="text-xs text-muted-foreground">font-display • text-xl • semibold</p>
          </div>
          <p className="max-w-2xl text-base text-foreground">
            Texto de corpo em Inter para leitura confortável em telas executivas: controle, clareza
            e organização em primeiro lugar.
          </p>
          <div className="flex flex-col gap-1">
            <code className="font-mono text-sm text-foreground">
              document_chunks · embedding vector(1536)
            </code>
            <p className="text-xs text-muted-foreground">font-mono • text-sm</p>
          </div>
          <p className="text-sm text-muted-foreground">
            Texto de apoio em text-sm text-muted-foreground (contraste AA sobre superfícies claras).
          </p>
        </div>
      </SectionCard>

      <SectionCard
        title="Raios, sombras e superfícies"
        description="Cards com raio 12px (rounded-lg); sombras leves centralizadas em tokens."
      >
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div className="flex h-20 items-center justify-center rounded-sm border border-border bg-card text-xs shadow-xs">
            rounded-sm
          </div>
          <div className="flex h-20 items-center justify-center rounded-md border border-border bg-card text-xs shadow-xs">
            rounded-md
          </div>
          <div className="flex h-20 items-center justify-center rounded-lg border border-border bg-card text-xs shadow-sm">
            rounded-lg (12px)
          </div>
          <div className="flex h-20 items-center justify-center rounded-xl border border-border bg-card text-xs shadow-md">
            rounded-xl
          </div>
        </div>
      </SectionCard>

      <SectionCard
        title="Botões"
        description="Alturas: default 40px, sm 36px, lg 44px, icon 40px. Variantes preservam a API existente."
      >
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <Button>Primário</Button>
            <Button variant="secondary">Secundário</Button>
            <Button variant="outline">Contorno</Button>
            <Button variant="ghost">Fantasma</Button>
            <Button variant="destructive">Destrutivo</Button>
            <Button variant="link">Link</Button>
            <Button disabled>Desabilitado</Button>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button size="sm">Pequeno</Button>
            <Button>Padrão</Button>
            <Button size="lg">Grande</Button>
            <Button size="icon" aria-label="Ação de ícone">
              <FileText aria-hidden="true" />
            </Button>
          </div>
        </div>
      </SectionCard>

      <SectionCard
        title="Badges (selos)"
        description="Variantes semânticas com tons suaves; texto em tokens fortes para contraste."
      >
        <div className="flex flex-wrap items-center gap-2">
          <Badge>default</Badge>
          <Badge variant="secondary">secondary</Badge>
          <Badge variant="success">success</Badge>
          <Badge variant="warning">warning</Badge>
          <Badge variant="destructive">destructive</Badge>
          <Badge variant="outline">outline</Badge>
          <Badge variant="copper">copper</Badge>
        </div>
      </SectionCard>

      <SectionCard
        title="Formulários"
        description="Inputs/select/textarea com 44px de altura, foco acessível, aria-invalid e mensagens em pt-BR."
      >
        <div className="grid gap-5 sm:grid-cols-2">
          <FormField
            id="demo-nome"
            label="Nome"
            hint="Texto de apoio associado ao campo via aria-describedby."
            required
          >
            <Input placeholder="Ex.: Maria Silva" />
          </FormField>
          <FormField id="demo-email" label="E-mail" error="Informe um e-mail válido.">
            <Input type="email" defaultValue="invalido" aria-invalid />
          </FormField>
          <div className="flex flex-col gap-2">
            <Label htmlFor="demo-select">Tipo de arquivo</Label>
            <Select defaultValue="pdf">
              <SelectTrigger id="demo-select" aria-label="Tipo de arquivo">
                <SelectValue placeholder="Selecione" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="pdf">PDF</SelectItem>
                <SelectItem value="docx">DOCX</SelectItem>
                <SelectItem value="txt">TXT</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <FormField id="demo-disabled" label="Campo desabilitado">
            <Input disabled defaultValue="Somente leitura" />
          </FormField>
          <FormField id="demo-textarea" label="Descrição (opcional)" className="sm:col-span-2">
            <Textarea rows={3} placeholder="Até 500 caracteres" />
          </FormField>
        </div>
      </SectionCard>

      <SectionCard
        title="Entrada por voz (VoiceInput)"
        description="Componente reutilizável de ditado integrado ao Textarea: consentimento no primeiro uso por navegador, gravação com limite de 2 minutos, transcrição pt-BR e inserção editável no campo (sem envio automático)."
      >
        <VoiceInputDemo />
      </SectionCard>

      <SectionCard
        title="Alertas e estados"
        description="default, destructive, success e warning; título em font-display."
      >
        <div className="flex flex-col gap-3">
          <Alert>
            <AlertTitle>Informação</AlertTitle>
            <AlertDescription>Alerta neutro para avisos gerais da interface.</AlertDescription>
          </Alert>
          <Alert variant="success">
            <AlertTitle>Documento indexado</AlertTitle>
            <AlertDescription>Conteúdo disponível para perguntas no assistente.</AlertDescription>
          </Alert>
          <Alert variant="warning">
            <AlertTitle>Indexação em andamento</AlertTitle>
            <AlertDescription>Você poderá perguntar em instantes.</AlertDescription>
          </Alert>
          <Alert variant="destructive">
            <AlertTitle>Não foi possível concluir</AlertTitle>
            <AlertDescription>Tente novamente em instantes.</AlertDescription>
          </Alert>
          <Separator />
          <div className="grid gap-4 sm:grid-cols-2">
            <EmptyState
              icon={<Inbox />}
              title="Nenhum item por aqui"
              description="Estado vazio com orientação e ação primária."
              action={<Button size="sm">Enviar primeiro documento</Button>}
            />
            <ErrorState
              title="Não foi possível carregar"
              description="Estado de erro com ação de recuperação."
              retryHref="/design-system"
            />
          </div>
        </div>
      </SectionCard>

      <SectionCard
        title="Cards, indicadores e listas"
        description="SectionCard, StatCard, ListRow e DataList (dados de exemplo da documentação)."
      >
        <div className="flex flex-col gap-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <StatCard
              label="Documentos"
              value="12"
              icon={<FileText />}
              hint="Indicador com dado real em produção"
            />
            <StatCard
              label="Indexados"
              value="10"
              icon={<Inbox />}
              trend="up"
              trendLabel="+2 nesta semana"
            />
            <StatCard
              label="Membros"
              value="3"
              icon={<Users />}
              trend="neutral"
              trendLabel="Sem alteração"
            />
          </div>
          <div className="grid gap-3">
            <ListRow
              title="Contrato de prestação de serviços"
              description="Exemplo de linha de lista com descrição e metadados."
              meta="PDF • 1,2 MB"
              href="#"
              trailing={<Badge variant="success">Indexado</Badge>}
            />
            <ListRow
              title="Regimento interno"
              description="Linha sem link (apenas exibição)."
              meta="DOCX • 340 KB"
              trailing={<Badge variant="warning">Pendente</Badge>}
            />
          </div>
          <DataList
            items={[
              { label: "Razão social", value: "Trygg Condo Tech" },
              { label: "Documento", value: "12.345.678/0001-90" },
              { label: "Plano", value: <Badge variant="copper">Premium</Badge> },
              { label: "Status", value: <Badge variant="success">Ativo</Badge> },
            ]}
          />
        </div>
      </SectionCard>

      <SectionCard
        title="Tabela"
        description="Table com wrapper responsivo (rolagem horizontal no mobile) e cabeçalho em font-display."
      >
        <Table>
          <TableCaption>Exemplo de tabela — dados apenas para demonstração visual.</TableCaption>
          <TableHeader>
            <TableRow>
              <TableHead>Documento</TableHead>
              <TableHead>Tipo</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Tamanho</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow>
              <TableCell className="font-medium">Regimento interno</TableCell>
              <TableCell>PDF</TableCell>
              <TableCell>
                <Badge variant="success">Indexado</Badge>
              </TableCell>
              <TableCell className="text-right font-mono text-xs">78 KB</TableCell>
            </TableRow>
            <TableRow>
              <TableCell className="font-medium">Planilha de rateio</TableCell>
              <TableCell>XLSX</TableCell>
              <TableCell>
                <Badge variant="outline">Não indexado</Badge>
              </TableCell>
              <TableCell className="text-right font-mono text-xs">1,4 MB</TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </SectionCard>

      <SectionCard
        title="Overlays e navegação"
        description="Tabs, Dialog, Sheet, DropdownMenu, Tooltip, Avatar e Skeleton (Radix + tokens)."
      >
        <div className="flex flex-col gap-6">
          <Tabs defaultValue="resumo">
            <TabsList>
              <TabsTrigger value="resumo">Resumo</TabsTrigger>
              <TabsTrigger value="detalhes">Detalhes</TabsTrigger>
            </TabsList>
            <TabsContent value="resumo">
              <p className="text-sm text-muted-foreground">
                Conteúdo da aba “Resumo” usando tokens semânticos.
              </p>
            </TabsContent>
            <TabsContent value="detalhes">
              <p className="text-sm text-muted-foreground">
                Conteúdo da aba “Detalhes” com tipografia Inter.
              </p>
            </TabsContent>
          </Tabs>

          <Separator />

          <div className="flex flex-wrap items-center gap-3">
            <Dialog>
              <DialogTrigger className={buttonVariants({ variant: "outline" })}>
                Abrir dialog
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Confirmar ação</DialogTitle>
                  <DialogDescription>
                    Exemplo de diálogo acessível com título e descrição obrigatórios.
                  </DialogDescription>
                </DialogHeader>
                <DialogFooter>
                  <Button type="button">Confirmar</Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>

            <Sheet>
              <SheetTrigger className={buttonVariants({ variant: "outline" })}>
                Abrir sheet
              </SheetTrigger>
              <SheetContent side="right">
                <SheetHeader>
                  <SheetTitle>Filtros</SheetTitle>
                  <SheetDescription>
                    Drawer lateral para filtros e overlays em telas menores.
                  </SheetDescription>
                </SheetHeader>
                <div className="flex flex-col gap-3">
                  <FormField id="sheet-consulta" label="Buscar documento">
                    <Input placeholder="Nome do arquivo" />
                  </FormField>
                </div>
                <SheetFooter>
                  <Button type="button">Aplicar filtros</Button>
                </SheetFooter>
              </SheetContent>
            </Sheet>

            <DropdownMenu>
              <DropdownMenuTrigger className={buttonVariants({ variant: "outline" })}>
                Abrir menu
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                <DropdownMenuLabel>Item</DropdownMenuLabel>
                <DropdownMenuItem>Visualizar</DropdownMenuItem>
                <DropdownMenuItem>Baixar</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem className="text-destructive-strong">Excluir</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger className={buttonVariants({ variant: "outline" })}>
                  Tooltip
                </TooltipTrigger>
                <TooltipContent>Texto de ajuda acessível</TooltipContent>
              </Tooltip>
            </TooltipProvider>

            <Avatar>
              <AvatarFallback>SA</AvatarFallback>
            </Avatar>
          </div>

          <div className="flex flex-col gap-2">
            <Label>Carregando</Label>
            <div className="grid gap-2 sm:max-w-md" aria-busy="true">
              <Skeleton className="h-4 w-48" />
              <Skeleton className="h-11 w-full" />
              <Skeleton className="h-4 w-32" />
            </div>
          </div>
        </div>
      </SectionCard>

      <SectionCard
        title="Marca"
        description="BrandMark (monograma geométrico + wordmark) e favicon em src/app/icon.svg."
      >
        <div className="flex flex-wrap items-center gap-6">
          <Card className="px-6 py-5">
            <div className="flex flex-col gap-2">
              <BrandMark size="sm" />
              <BrandMark size="md" />
              <BrandMark size="lg" />
            </div>
          </Card>
          <Card className="px-6 py-5">
            <div className="flex flex-col items-center gap-2">
              <BrandMark variant="compact" size="lg" />
              <span className="text-xs text-muted-foreground">variante compact</span>
            </div>
          </Card>
        </div>
      </SectionCard>
    </main>
  );
}
