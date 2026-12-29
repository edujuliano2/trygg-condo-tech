import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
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

describe("primitivos do Design System", () => {
  it("Badge renderiza variantes semânticas com atributos data-slot", () => {
    const { rerender } = render(<Badge variant="success">Indexado</Badge>);
    const badge = screen.getByText("Indexado");
    expect(badge).toHaveAttribute("data-slot", "badge");
    expect(badge.className).toContain("text-success");

    rerender(<Badge variant="warning">Pendente</Badge>);
    expect(screen.getByText("Pendente").className).toContain("text-warning-strong");

    rerender(<Badge variant="destructive">Falha</Badge>);
    expect(screen.getByText("Falha").className).toContain("text-destructive");

    rerender(<Badge variant="copper">Premium</Badge>);
    expect(screen.getByText("Premium").className).toContain("text-copper-strong");

    rerender(<Badge variant="outline">Não indexado</Badge>);
    expect(screen.getByText("Não indexado").className).toContain("border-border");
  });

  it("Button mantém variantes e tamanhos com alturas do design system", () => {
    const { rerender } = render(<Button>Salvar</Button>);
    expect(screen.getByRole("button", { name: "Salvar" }).className).toContain("h-10");

    rerender(<Button size="sm">Pequeno</Button>);
    expect(screen.getByRole("button", { name: "Pequeno" }).className).toContain("h-9");

    rerender(<Button size="lg">Grande</Button>);
    expect(screen.getByRole("button", { name: "Grande" }).className).toContain("h-11");

    rerender(
      <Button size="icon" aria-label="Ícone">
        x
      </Button>,
    );
    expect(screen.getByRole("button", { name: "Ícone" }).className).toContain("size-10");
  });

  it("Input e Textarea usam altura mínima de 44px e suportam aria-invalid", () => {
    render(
      <div>
        <Input aria-label="Nome" aria-invalid />
        <Textarea aria-label="Descrição" />
      </div>,
    );

    const input = screen.getByLabelText("Nome");
    expect(input.className).toContain("h-11");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("Descrição").className).toContain("min-h-11");
  });

  it("Alert suporta variantes success/warning/destructive com role=alert", () => {
    const { rerender } = render(
      <Alert variant="success">
        <AlertTitle>Indexado</AlertTitle>
        <AlertDescription>Disponível para perguntas.</AlertDescription>
      </Alert>,
    );
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.getByText("Indexado")).toBeInTheDocument();
    expect(screen.getByRole("alert").className).toContain("border-success/30");

    rerender(
      <Alert variant="warning">
        <AlertTitle>Atenção</AlertTitle>
        <AlertDescription>Em andamento.</AlertDescription>
      </Alert>,
    );
    expect(screen.getByRole("alert").className).toContain("text-warning-strong");

    rerender(
      <Alert variant="destructive">
        <AlertTitle>Erro</AlertTitle>
        <AlertDescription>Falhou.</AlertDescription>
      </Alert>,
    );
    expect(screen.getByRole("alert").className).toContain("text-destructive");
  });

  it("Table renderiza cabeçalho, linhas, células e legenda com wrapper responsivo", () => {
    render(
      <Table>
        <TableCaption>Documentos</TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead>Documento</TableHead>
            <TableHead>Status</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow>
            <TableCell>Regimento</TableCell>
            <TableCell>Indexado</TableCell>
          </TableRow>
        </TableBody>
      </Table>,
    );

    expect(screen.getByRole("table")).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Documento" })).toBeInTheDocument();
    expect(screen.getByRole("cell", { name: "Regimento" })).toBeInTheDocument();
    expect(screen.getByText("Documentos")).toBeInTheDocument();
    expect(document.querySelector('[data-slot="table-container"]')).toHaveClass("overflow-x-auto");
  });

  it("Skeleton, Separator e Avatar renderizam com tokens", () => {
    render(
      <div>
        <Skeleton data-testid="skeleton" />
        <Separator />
        <Avatar>
          <AvatarFallback>SA</AvatarFallback>
        </Avatar>
      </div>,
    );

    expect(screen.getByTestId("skeleton")).toHaveClass("bg-muted");
    expect(document.querySelector('[data-slot="separator"]')).toBeInTheDocument();
    expect(screen.getByText("SA")).toBeInTheDocument();
  });

  it("Dialog abre com título/descrição e botão de fechar acessível", async () => {
    const user = userEvent.setup();
    render(
      <Dialog>
        <DialogTrigger>Abrir</DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirmar ação</DialogTitle>
            <DialogDescription>Descrição do diálogo.</DialogDescription>
          </DialogHeader>
        </DialogContent>
      </Dialog>,
    );

    await user.click(screen.getByRole("button", { name: "Abrir" }));

    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText("Confirmar ação")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Fechar" })).toBeInTheDocument();
  });

  it("Tabs alterna o conteúdo exibido", async () => {
    const user = userEvent.setup();
    render(
      <Tabs defaultValue="resumo">
        <TabsList>
          <TabsTrigger value="resumo">Resumo</TabsTrigger>
          <TabsTrigger value="detalhes">Detalhes</TabsTrigger>
        </TabsList>
        <TabsContent value="resumo">Conteúdo resumo</TabsContent>
        <TabsContent value="detalhes">Conteúdo detalhes</TabsContent>
      </Tabs>,
    );

    expect(screen.getByText("Conteúdo resumo")).toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: "Detalhes" }));
    expect(await screen.findByText("Conteúdo detalhes")).toBeInTheDocument();
  });

  it("Select renderiza trigger com valor selecionado e rótulo acessível", () => {
    render(
      <Select defaultValue="pdf">
        <SelectTrigger aria-label="Tipo de arquivo">
          <SelectValue placeholder="Selecione" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="pdf">PDF</SelectItem>
          <SelectItem value="docx">DOCX</SelectItem>
        </SelectContent>
      </Select>,
    );

    const trigger = screen.getByRole("combobox", { name: "Tipo de arquivo" });
    expect(trigger).toBeInTheDocument();
    expect(trigger.className).toContain("h-11");
    expect(screen.getByText("PDF")).toBeInTheDocument();
  });
});
