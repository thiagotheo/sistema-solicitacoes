import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
} from "firebase/auth";
import type { User } from "firebase/auth";
import {
  addDoc,
  collection,
  doc,
  getDocs,
  orderBy,
  query,
  Timestamp,
  updateDoc,
} from "firebase/firestore";
import {
  AlertCircle,
  CheckCircle2,
  ClipboardList,
  FilePlus2,
  FileText,
  FileCheck2,
  Landmark,
  LayoutDashboard,
  LogOut,
  Search,
  ShieldCheck,
  Users,
} from "lucide-react";
import { auth, db } from "./firebase";
import "./style.css";

type Status = "Solicitado" | "Pendente" | "Assinado" | "Entregue";
type Pendencia = { descricao: string; criadaEm: string; resolvidaEm?: string };

type Solicitacao = {
  id: string;
  nome: string;
  nascimento: string;
  cpf: string;
  filiacao1: string;
  filiacao2?: string;
  telefone: string;
  tipo: string;
  status: Status;
  prazo?: string;
  data: string;
  pendencias?: Pendencia[];
  dataAssinatura?: string;
  dataEntrega?: string;
};

const hoje = () => new Date().toLocaleDateString("pt-BR");
const prazoEm30Dias = () => {
  const d = new Date();
  d.setDate(d.getDate() + 30);
  return d.toLocaleDateString("pt-BR");
};

function BrandMark({ small = false }: { small?: boolean }) {
  return (
    <div className={small ? "brand-mark small" : "brand-mark"} aria-label="Identidade visual CEJFB">
      <Landmark className="brand-mark-building" strokeWidth={1.8} />
      <span className="brand-mark-document"><FileCheck2 strokeWidth={2} /></span>
    </div>
  );
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authCarregando, setAuthCarregando] = useState(true);
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [erroLogin, setErroLogin] = useState("");
  const [dados, setDados] = useState<Solicitacao[]>([]);
  const [carregando, setCarregando] = useState(false);
  const [erroBanco, setErroBanco] = useState("");
  const [pagina, setPagina] = useState("Dashboard");
  const [busca, setBusca] = useState("");
  const [modalPendencia, setModalPendencia] = useState<string | null>(null);
  const [descricaoPendencia, setDescricaoPendencia] = useState("");
  const [salvando, setSalvando] = useState(false);

  useEffect(() => onAuthStateChanged(auth, (u) => {
    setUser(u);
    setAuthCarregando(false);
  }), []);

  async function carregarSolicitacoes() {
    setCarregando(true);
    setErroBanco("");
    try {
      const q = query(collection(db, "solicitacoes"), orderBy("data", "desc"));
      const snap = await getDocs(q);
      setDados(snap.docs.map((item) => ({ id: item.id, ...item.data() } as Solicitacao)));
    } catch (e) {
      console.error("Erro ao carregar solicitações:", e);
      setErroBanco("Não foi possível carregar as solicitações. Verifique as regras de acesso do Firestore.");
    } finally {
      setCarregando(false);
    }
  }

  useEffect(() => {
    if (user) void carregarSolicitacoes();
    else setDados([]);
  }, [user]);

  async function entrar(e: FormEvent) {
    e.preventDefault();
    setErroLogin("");
    try {
      await signInWithEmailAndPassword(auth, email.trim(), senha);
    } catch (error) {
      console.error(error);
      setErroLogin("Não foi possível entrar. Confira o e-mail e a senha cadastrados no Firebase.");
    }
  }

  async function criarSolicitacao(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setSalvando(true);
    try {
      await addDoc(collection(db, "solicitacoes"), {
        nome: String(form.get("nome") || "").trim(),
        nascimento: String(form.get("nascimento") || ""),
        cpf: String(form.get("cpf") || "").trim(),
        filiacao1: String(form.get("filiacao1") || "").trim(),
        filiacao2: String(form.get("filiacao2") || "").trim(),
        telefone: String(form.get("telefone") || "").trim(),
        tipo: String(form.get("tipo") || ""),
        status: "Solicitado",
        prazo: prazoEm30Dias(),
        data: hoje(),
        criadoEm: Timestamp.now(),
      });
      e.currentTarget.reset();
      await carregarSolicitacoes();
      setPagina("Lista");
      alert("Solicitação cadastrada com sucesso.");
    } catch (error) {
      console.error(error);
      alert("Não foi possível salvar. Verifique as permissões do Firestore.");
    } finally {
      setSalvando(false);
    }
  }

  async function registrarPendencia() {
    if (!modalPendencia || !descricaoPendencia.trim()) return;
    const item = dados.find((d) => d.id === modalPendencia);
    if (!item) return;
    setSalvando(true);
    try {
      const historico = [...(item.pendencias || []), { descricao: descricaoPendencia.trim(), criadaEm: hoje() }];
      await updateDoc(doc(db, "solicitacoes", item.id), {
        status: "Pendente",
        prazo: "",
        pendencias: historico,
      });
      setModalPendencia(null);
      setDescricaoPendencia("");
      await carregarSolicitacoes();
    } catch (error) {
      console.error(error);
      alert("Não foi possível registrar a pendência.");
    } finally {
      setSalvando(false);
    }
  }

  async function resolverPendencia(item: Solicitacao) {
    const historico = [...(item.pendencias || [])];
    const ultima = historico.length - 1;
    if (ultima >= 0) historico[ultima] = { ...historico[ultima], resolvidaEm: hoje() };
    try {
      await updateDoc(doc(db, "solicitacoes", item.id), {
        status: "Solicitado",
        prazo: prazoEm30Dias(),
        pendencias: historico,
        dataRegularizacao: hoje(),
      });
      await carregarSolicitacoes();
    } catch (error) {
      console.error(error);
      alert("Não foi possível resolver a pendência.");
    }
  }

  async function alterarStatus(item: Solicitacao, status: Status) {
    if (status === "Pendente") {
      setDescricaoPendencia("");
      setModalPendencia(item.id);
      return;
    }
    if (status === "Entregue" && item.status !== "Assinado") {
      alert("O documento precisa estar assinado antes de ser entregue.");
      return;
    }
    const atualizacao: Record<string, unknown> = { status };
    if (status === "Assinado") atualizacao.dataAssinatura = hoje();
    if (status === "Entregue") atualizacao.dataEntrega = hoje();
    try {
      await updateDoc(doc(db, "solicitacoes", item.id), atualizacao);
      await carregarSolicitacoes();
    } catch (error) {
      console.error(error);
      alert("Não foi possível atualizar o status.");
    }
  }

  const filtrados = useMemo(() => dados.filter((d) =>
    `${d.nome} ${d.cpf} ${d.tipo}`.toLowerCase().includes(busca.toLowerCase())
  ), [dados, busca]);

  if (authCarregando) return <div className="loading">Verificando acesso...</div>;

  if (!user) return (
    <main className="login-page">
      <form className="login-card" onSubmit={entrar}>
        <BrandMark />
        <h1>CEJFB</h1>
        <p>Sistema de Gestão de Documentos</p>
        <label>E-mail</label>
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Seu e-mail" required />
        <label>Senha</label>
        <input type="password" value={senha} onChange={(e) => setSenha(e.target.value)} placeholder="Sua senha" required />
        {erroLogin && <div className="error">{erroLogin}</div>}
        <button className="primary full" type="submit">Entrar</button>
      </form>
    </main>
  );

  const pendentes = dados.filter((d) => d.status === "Pendente").length;
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="side-brand"><BrandMark small /><strong>CEJFB</strong><span>Gestão de Documentos</span></div>
        <button className={pagina === "Dashboard" ? "nav active" : "nav"} onClick={() => setPagina("Dashboard")}><LayoutDashboard size={18}/> Dashboard</button>
        <button className={pagina === "Nova Solicitação" ? "nav active" : "nav"} onClick={() => setPagina("Nova Solicitação")}><FilePlus2 size={18}/> Nova Solicitação</button>
        <button className={pagina === "Lista" ? "nav active" : "nav"} onClick={() => setPagina("Lista")}><ClipboardList size={18}/> Solicitações</button>
        <button className={pagina === "Relatórios" ? "nav active" : "nav"} onClick={() => setPagina("Relatórios")}><FileText size={18}/> Relatórios</button>
        <div className="side-bottom"><span className="user-email">{user.email}</span><button className="nav" onClick={() => signOut(auth)}><LogOut size={18}/> Sair</button></div>
      </aside>
      <main className="main-content">
        <header className="topbar"><div><span className="eyebrow">CENTRO DE EXCELÊNCIA DE EDUCAÇÃO EM TEMPO INTEGRAL E PROFISSIONAL JOANA DE FREITAS BARBOSA</span><h1>{pagina}</h1></div><div className="secure"><ShieldCheck size={18}/> Acesso autenticado</div></header>
        {erroBanco && <div className="error banner"><AlertCircle size={18}/>{erroBanco}</div>}
        {pagina === "Dashboard" && <>
          <section className="stats">
            <article className="stat"><span>Total de solicitações</span><strong>{dados.length}</strong></article>
            <article className="stat"><span>Solicitados</span><strong>{dados.filter((d) => d.status === "Solicitado").length}</strong></article>
            <article className="stat warning"><span>Pendentes</span><strong>{pendentes}</strong></article>
            <article className="stat success"><span>Entregues</span><strong>{dados.filter((d) => d.status === "Entregue").length}</strong></article>
          </section>
          <section className="panel"><h2>Atividade recente</h2>{dados.slice(0, 6).map((d) => <div className="recent" key={d.id}><div><strong>{d.nome}</strong><span>{d.tipo} · {d.data}</span></div><span className={`status ${d.status.toLowerCase()}`}>{d.status}</span></div>)}{!dados.length && <p className="muted">Nenhuma solicitação cadastrada.</p>}</section>
        </>}
        {pagina === "Nova Solicitação" && <form className="panel form-grid" onSubmit={criarSolicitacao}>
          <h2 className="span-all">Dados do solicitante</h2>
          <label>Nome completo<input name="nome" required /></label>
          <label>Data de nascimento<input name="nascimento" type="date" required /></label>
          <label>CPF<input name="cpf" required /></label>
          <label>Telefone<input name="telefone" required /></label>
          <label>Filiação 1<input name="filiacao1" required /></label>
          <label>Filiação 2<input name="filiacao2" /></label>
          <label>Tipo de documento<select name="tipo"><option>Certificado + Histórico</option><option>Transferência</option><option>Diploma</option></select></label>
          <div className="span-all"><button className="primary" disabled={salvando}>{salvando ? "Salvando..." : "Salvar solicitação"}</button></div>
        </form>}
        {pagina === "Lista" && <section className="panel"><div className="list-heading"><div><h2>Consultar solicitações</h2><p className="list-subtitle">Os registros só serão exibidos depois de uma pesquisa.</p></div><div className="search"><Search size={17}/><input placeholder="Digite nome, CPF ou documento" value={busca} onChange={(e) => setBusca(e.target.value)}/>{busca && <button type="button" className="clear-search" onClick={() => setBusca("")} aria-label="Limpar pesquisa">×</button>}</div></div>
          {!busca.trim() ? <div className="search-empty"><Search size={30}/><strong>Pesquise uma solicitação</strong><span>Digite o nome do estudante, CPF ou tipo de documento para consultar.</span></div>
            : carregando ? <p className="muted">Carregando...</p>
            : filtrados.map((d) => <article className="request" key={d.id}>
            <div className="request-head"><div><h3>{d.nome}</h3><span>{d.tipo} · CPF {d.cpf}</span></div><span className={`status ${d.status.toLowerCase()}`}>{d.status}</span></div>
            <div className="details"><span>Nascimento: {d.nascimento}</span><span>Telefone: {d.telefone}</span><span>Prazo: {d.prazo || "Suspenso por pendência"}</span></div>
            {(d.pendencias || []).map((p, i) => <div className="pendency" key={`${d.id}-${i}`}><strong>Pendência {i + 1}:</strong> {p.descricao} <span>Aberta: {p.criadaEm}{p.resolvidaEm ? ` · Resolvida: ${p.resolvidaEm}` : ""}</span></div>)}
            <div className="actions">
              {d.status !== "Entregue" && <button className="button warning-button" onClick={() => alterarStatus(d, "Pendente")}>Registrar pendência</button>}
              {d.status === "Pendente" && <button className="button" onClick={() => resolverPendencia(d)}>Resolver pendência</button>}
              {d.status === "Solicitado" && <button className="button" onClick={() => alterarStatus(d, "Assinado")}>Assinado</button>}
              {d.status === "Assinado" && <button className="button success-button" onClick={() => alterarStatus(d, "Entregue")}>Entregue</button>}
            </div>
          </article>)}
          {!!busca.trim() && !carregando && !filtrados.length && <div className="search-empty compact"><strong>Nenhuma solicitação encontrada</strong><span>Confira os dados digitados e tente novamente.</span></div>}
        </section>}
        {pagina === "Relatórios" && <section className="panel"><h2>Resumo de solicitações</h2><p>Total: <strong>{dados.length}</strong></p><p>Pendentes: <strong>{pendentes}</strong></p><p>Assinados: <strong>{dados.filter((d) => d.status === "Assinado").length}</strong></p><p>Entregues: <strong>{dados.filter((d) => d.status === "Entregue").length}</strong></p></section>}
      </main>
      {modalPendencia && <div className="modal-backdrop"><form className="modal" onSubmit={(e) => {e.preventDefault(); void registrarPendencia();}}><h2>Registrar pendência</h2><p>Descreva o que precisa ser regularizado. O prazo ficará suspenso até a resolução.</p><textarea value={descricaoPendencia} onChange={(e) => setDescricaoPendencia(e.target.value)} required rows={4} placeholder="Descreva a pendência..."/><div className="modal-actions"><button type="button" className="button" onClick={() => setModalPendencia(null)}>Cancelar</button><button className="primary" disabled={salvando}>Salvar pendência</button></div></form></div>}
    </div>
  );
}
