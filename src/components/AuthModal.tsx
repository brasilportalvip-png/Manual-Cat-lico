import React, { useEffect, useState } from "react";
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  type User as FirebaseUser,
} from "firebase/auth";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  User,
  X,
} from "lucide-react";
import { auth } from "../firebase";

/**
 * Em produção usa o domínio configurado em VITE_API_URL.
 * Caso a variável não exista, usa o domínio oficial do projeto.
 *
 * Vercel:
 * VITE_API_URL=https://manual-cat-lico.vercel.app
 */
// Mesmo endereço do site (produção, Preview da Vercel e app Android, que abre o site).
const API_URL = "";

interface AuthModalProps {
  /** Chamado depois do login bem-sucedido. */
  onClose?: () => void;
  /** Fechar sem entrar (o conteúdo público continua acessível). */
  onDismiss?: () => void;
}

interface ApiErrorResponse {
  error?: string;
  message?: string;
}

function getOrCreateDeviceId(): string {
  const storageKey = "manual_catolico_device_id";
  let existingDeviceId: string | null = null;
  try {
    existingDeviceId = localStorage.getItem(storageKey);
  } catch {
    existingDeviceId = null;
  }

  if (existingDeviceId) {
    return existingDeviceId;
  }

  const newDeviceId =
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : [
          Date.now(),
          Math.random().toString(36).slice(2),
          Math.random().toString(36).slice(2),
        ].join("-");

  try {
    localStorage.setItem(storageKey, newDeviceId);
  } catch {
    /* navegação privada: segue sem guardar */
  }

  return newDeviceId;
}

async function readApiResponse(
  response: Response
): Promise<ApiErrorResponse> {
  try {
    return (await response.json()) as ApiErrorResponse;
  } catch {
    return {};
  }
}

/**
 * Cria ou atualiza o documento do usuário no Firestore por meio do backend.
 *
 * Essa função só deve ser chamada depois de o e-mail estar confirmado,
 * pois o backend protege a concessão dos créditos promocionais.
 */
async function synchronizeUserProfile(
  firebaseUser: FirebaseUser
): Promise<void> {
  const idToken = await firebaseUser.getIdToken(true);

  const response = await fetch(`${API_URL}/api/users/create`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      displayName: firebaseUser.displayName?.trim() || "",
      deviceId: getOrCreateDeviceId(),
      browser:
        typeof navigator !== "undefined"
          ? navigator.userAgent
          : "unknown",
    }),
  });

  const data = await readApiResponse(response);

  if (!response.ok) {
    throw new Error(
      data.error ||
        data.message ||
        `Não foi possível sincronizar o perfil. Código ${response.status}.`
    );
  }
}

function getFirebaseErrorMessage(error: unknown): string {
  const code =
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof error.code === "string"
      ? error.code
      : "";

  if (
    error instanceof Error &&
    !code &&
    error.message.trim()
  ) {
    return error.message;
  }

  switch (code) {
    case "auth/email-already-in-use":
      return "Este e-mail já possui uma conta. Entre usando sua senha.";

    case "auth/invalid-email":
      return "Digite um endereço de e-mail válido.";

    case "auth/weak-password":
      return "A senha deve possuir pelo menos 6 caracteres.";

    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
      return "E-mail ou senha incorretos.";

    case "auth/user-disabled":
      return "Esta conta foi bloqueada. Entre em contato com o suporte.";

    case "auth/too-many-requests":
      return "Foram realizadas muitas tentativas. Aguarde alguns minutos.";

    case "auth/network-request-failed":
      return "Não foi possível conectar. Verifique sua internet.";

    case "auth/operation-not-allowed":
      return "O login por e-mail e senha não está habilitado no Firebase.";

    case "auth/internal-error":
      return "O Firebase encontrou um erro interno. Tente novamente.";

    default:
      return "Não foi possível continuar. Verifique os dados e tente novamente.";
  }
}

export default function AuthModal({
  onClose,
  onDismiss,
}: AuthModalProps) {
  const [mode, setMode] =
    useState<"login" | "register">("register");

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [showPassword, setShowPassword] =
    useState(false);

  const [loading, setLoading] = useState(false);
  const [resendingVerification, setResendingVerification] =
    useState(false);

  const [showResendVerification, setShowResendVerification] =
    useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [resettingPassword, setResettingPassword] = useState(false);

  // Esc fecha a janela.
  useEffect(() => {
    if (!onDismiss) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onDismiss();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onDismiss]);

  const handleForgotPassword = async () => {
    const normalizedEmail = email.trim().toLowerCase();
    setError("");
    setSuccess("");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setError("Digite seu e-mail no campo acima para receber o link de nova senha.");
      return;
    }
    setResettingPassword(true);
    try {
      auth.languageCode = "pt-BR";
      await sendPasswordResetEmail(auth, normalizedEmail);
      setSuccess("Se existir uma conta com este e-mail, enviamos um link para criar uma nova senha. Veja também Spam e Promoções.");
    } catch (caughtError: unknown) {
      const code = (caughtError as { code?: string })?.code;
      // Não revela se o e-mail existe ou não.
      if (code === "auth/user-not-found") {
        setSuccess("Se existir uma conta com este e-mail, enviamos um link para criar uma nova senha. Veja também Spam e Promoções.");
      } else {
        setError(getFirebaseErrorMessage(caughtError));
      }
    } finally {
      setResettingPassword(false);
    }
  };

  const resetMessages = () => {
    setError("");
    setSuccess("");
    setShowResendVerification(false);
  };

  const selectMode = (
    selectedMode: "login" | "register"
  ) => {
    setMode(selectedMode);
    setPassword("");
    setShowPassword(false);
    resetMessages();
  };

  const handleResendVerification = async () => {
    const normalizedEmail = email.trim().toLowerCase();

    setError("");
    setSuccess("");

    if (!normalizedEmail) {
      setError(
        "Digite seu e-mail para reenviar a confirmação."
      );
      return;
    }

    if (!password) {
      setError(
        "Digite sua senha para reenviar a confirmação."
      );
      return;
    }

    setResendingVerification(true);

    try {
      const result = await signInWithEmailAndPassword(
        auth,
        normalizedEmail,
        password
      );

      await result.user.reload();

      if (result.user.emailVerified) {
        await synchronizeUserProfile(result.user);

        setShowResendVerification(false);
        setSuccess(
          "Seu e-mail já está confirmado. O perfil foi sincronizado. Clique em Entrar."
        );

        return;
      }

      auth.languageCode = "pt-BR";

      await sendEmailVerification(result.user);

      setShowResendVerification(false);
      setSuccess(
        "Enviamos um novo link de confirmação. Verifique também Spam, Lixo eletrônico e Promoções."
      );
    } catch (caughtError: unknown) {
      console.error(
        "Erro ao reenviar confirmação:",
        caughtError
      );

      setError(getFirebaseErrorMessage(caughtError));
    } finally {
      if (auth.currentUser) {
        try {
          await signOut(auth);
        } catch (signOutError) {
          console.error(
            "Erro ao encerrar sessão temporária:",
            signOutError
          );
        }
      }

      setResendingVerification(false);
    }
  };

  const handleRegister = async () => {
    const normalizedName = name.trim();
    const normalizedEmail = email.trim().toLowerCase();

    if (normalizedName.length < 2) {
      throw new Error(
        "Digite seu nome com pelo menos 2 caracteres."
      );
    }

    const result = await createUserWithEmailAndPassword(
      auth,
      normalizedEmail,
      password
    );

    await updateProfile(result.user, {
      displayName: normalizedName,
    });

    auth.languageCode = "pt-BR";

    await sendEmailVerification(result.user);
    await signOut(auth);

    setMode("login");
    setPassword("");
    setShowPassword(false);
    setShowResendVerification(false);

    setSuccess(
      "Conta criada com sucesso. Enviamos um link de confirmação para seu e-mail. Depois de confirmar, volte e entre na sua conta."
    );
  };

  const handleLogin = async () => {
    const normalizedEmail = email.trim().toLowerCase();

    const result = await signInWithEmailAndPassword(
      auth,
      normalizedEmail,
      password
    );

    await result.user.reload();

    if (!result.user.emailVerified) {
      setShowResendVerification(true);

      await signOut(auth);

      throw new Error(
        "Seu e-mail ainda não foi confirmado. Verifique sua caixa de entrada, Spam, Lixo eletrônico ou Promoções."
      );
    }

    setShowResendVerification(false);

    /**
     * Somente depois da confirmação:
     * - cria o documento no Firestore;
     * - aplica os créditos iniciais;
     * - registra as proteções antifraude;
     * - atualiza perfis já existentes.
     */
    await synchronizeUserProfile(result.user);

    if (onClose) {
      onClose();
    }
  };

  const handleSubmit = async (
    event: React.FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();

    if (loading || resendingVerification) {
      return;
    }

    setError("");
    setSuccess("");
    setShowResendVerification(false);
    setLoading(true);

    try {
      if (mode === "register") {
        await handleRegister();
      } else {
        await handleLogin();
      }
    } catch (caughtError: unknown) {
      console.error(
        `Erro durante ${mode === "register" ? "cadastro" : "login"}:`,
        caughtError
      );

      const message = getFirebaseErrorMessage(caughtError);

      setError(message);

      if (
        mode === "login" &&
        message.includes("ainda não foi confirmado")
      ) {
        setShowResendVerification(true);
      }

      /**
       * Se a autenticação funcionou, mas a sincronização do backend falhou,
       * encerramos a sessão para impedir que o App tente carregar um perfil
       * inexistente ou incompleto.
       */
      if (
        mode === "login" &&
        auth.currentUser &&
        !message.includes("ainda não foi confirmado")
      ) {
        try {
          await signOut(auth);
        } catch (signOutError) {
          console.error(
            "Erro ao encerrar sessão após falha:",
            signOutError
          );
        }
      }
    } finally {
      setLoading(false);
    }
  };

  const isBusy = loading || resendingVerification || resettingPassword;

  return (
    <div
      className="mc-modal-backdrop fixed inset-0 z-[99999] flex items-center justify-center overflow-y-auto bg-black/85 px-3 py-4 backdrop-blur-sm sm:px-5 sm:py-6"
      onClick={(event) => {
        if (event.target === event.currentTarget && onDismiss && !isBusy) onDismiss();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-modal-title"
        className="mc-modal relative my-auto w-full max-w-md overflow-hidden rounded-3xl border border-amber-500/60 bg-[#FFFDF7] shadow-[0_0_50px_rgba(245,158,11,0.35)] sm:max-w-lg lg:max-w-xl"
      >
        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            disabled={isBusy}
            className="absolute right-3 top-3 z-10 rounded-full p-2 text-stone-500 transition hover:bg-black/10"
            aria-label="Fechar e continuar sem entrar"
          >
            <X className="h-5 w-5" />
          </button>
        )}
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute -left-20 -top-20 h-52 w-52 rounded-full bg-amber-300/20 blur-3xl" />
          <div className="absolute -bottom-20 -right-20 h-52 w-52 rounded-full bg-stone-700/10 blur-3xl" />
        </div>

        <div className="relative px-4 pb-6 pt-5 sm:px-8 sm:pb-8 sm:pt-7">
          <div className="flex flex-col items-center text-center">
            <div className="relative">
              <div className="absolute inset-0 rounded-full bg-amber-400/30 blur-xl" />

              <img
                src="/images/irmao-teofilo-avatar.webp"
                alt="Irmão Teófilo"
                className="relative h-24 w-24 rounded-full border-4 border-amber-500 object-cover shadow-xl sm:h-28 sm:w-28 lg:h-32 lg:w-32"
              />
            </div>

            <p className="mt-4 text-xs font-bold uppercase tracking-[0.22em] text-amber-700">
              Manual Católico
            </p>

            <h2 id="auth-modal-title" className="mt-2 font-serif text-2xl font-bold leading-tight text-stone-900 sm:text-3xl">
              A paz de Cristo, meu irmão!
            </h2>

            <p className="mt-2 max-w-md text-sm leading-relaxed text-stone-600 sm:text-base">
              {mode === "register"
                ? "É uma alegria recebê-lo. Crie sua conta grátis e ganhe créditos para conversar com o Irmão Teófilo."
                : "Seja novamente bem-vindo. Entre para continuar sua caminhada de fé."}
            </p>
          </div>

          <div className="mt-6 grid grid-cols-2 rounded-2xl border border-stone-200 bg-stone-100 p-1">
            <button
              type="button"
              disabled={isBusy}
              onClick={() => selectMode("register")}
              className={`rounded-xl px-3 py-2.5 text-sm font-bold transition-all disabled:opacity-60 ${
                mode === "register"
                  ? "bg-white text-amber-800 shadow-sm"
                  : "text-stone-500 hover:text-stone-800"
              }`}
            >
              Criar conta
            </button>

            <button
              type="button"
              disabled={isBusy}
              onClick={() => selectMode("login")}
              className={`rounded-xl px-3 py-2.5 text-sm font-bold transition-all disabled:opacity-60 ${
                mode === "login"
                  ? "bg-white text-amber-800 shadow-sm"
                  : "text-stone-500 hover:text-stone-800"
              }`}
            >
              Entrar
            </button>
          </div>

          <form
            onSubmit={handleSubmit}
            className="mt-5 space-y-4"
          >
            {mode === "register" && (
              <div>
                <label
                  htmlFor="auth-name"
                  className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-stone-600"
                >
                  Seu nome
                </label>

                <div className="relative">
                  <User className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-amber-700" />

                  <input
                    id="auth-name"
                    type="text"
                    value={name}
                    onChange={(event) =>
                      setName(event.target.value)
                    }
                    placeholder="Como devemos chamar você?"
                    autoComplete="name"
                    minLength={2}
                    maxLength={100}
                    required
                    disabled={isBusy}
                    className="min-h-12 w-full rounded-xl border-2 border-stone-200 bg-white py-3 pl-12 pr-4 text-sm text-stone-900 outline-none transition-all placeholder:text-stone-400 focus:border-amber-500 focus:shadow-[0_0_18px_rgba(245,158,11,0.25)] disabled:opacity-60 sm:min-h-14 sm:text-base"
                  />
                </div>
              </div>
            )}

            <div>
              <label
                htmlFor="auth-email"
                className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-stone-600"
              >
                Seu e-mail
              </label>

              <div className="relative">
                <Mail className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-amber-700" />

                <input
                  id="auth-email"
                  type="email"
                  value={email}
                  onChange={(event) =>
                    setEmail(event.target.value)
                  }
                  placeholder="seuemail@exemplo.com"
                  autoComplete="email"
                  required
                  disabled={isBusy}
                  className="min-h-12 w-full rounded-xl border-2 border-stone-200 bg-white py-3 pl-12 pr-4 text-sm text-stone-900 outline-none transition-all placeholder:text-stone-400 focus:border-amber-500 focus:shadow-[0_0_18px_rgba(245,158,11,0.25)] disabled:opacity-60 sm:min-h-14 sm:text-base"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="auth-password"
                className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-stone-600"
              >
                Sua senha
              </label>

              <div className="relative">
                <Lock className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-amber-700" />

                <input
                  id="auth-password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(event) =>
                    setPassword(event.target.value)
                  }
                  placeholder={
                    mode === "register"
                      ? "Crie uma senha com pelo menos 6 caracteres"
                      : "Digite sua senha"
                  }
                  autoComplete={
                    mode === "register"
                      ? "new-password"
                      : "current-password"
                  }
                  required
                  minLength={6}
                  disabled={isBusy}
                  className="min-h-12 w-full rounded-xl border-2 border-stone-200 bg-white py-3 pl-12 pr-14 text-sm text-stone-900 outline-none transition-all placeholder:text-stone-400 focus:border-amber-500 focus:shadow-[0_0_18px_rgba(245,158,11,0.25)] disabled:opacity-60 sm:min-h-14 sm:text-base"
                />

                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() =>
                    setShowPassword((current) => !current)
                  }
                  className="absolute right-2 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-stone-500 transition-colors hover:bg-amber-50 hover:text-amber-800 disabled:opacity-60"
                  title={
                    showPassword
                      ? "Ocultar senha"
                      : "Mostrar senha"
                  }
                  aria-label={
                    showPassword
                      ? "Ocultar senha"
                      : "Mostrar senha"
                  }
                >
                  {showPassword ? (
                    <EyeOff className="h-5 w-5" />
                  ) : (
                    <Eye className="h-5 w-5" />
                  )}
                </button>
              </div>
            </div>

            {mode === "login" && (
              <div className="-mt-1 text-right">
                <button
                  type="button"
                  onClick={handleForgotPassword}
                  disabled={isBusy}
                  className="text-xs font-bold text-amber-800 underline underline-offset-4 disabled:opacity-60"
                >
                  {resettingPassword ? "Enviando link..." : "Esqueci minha senha"}
                </button>
              </div>
            )}

            {mode === "register" && (
              <p className="text-[11px] leading-relaxed text-stone-600">
                Ao criar a conta você concorda com os{" "}
                <a href="/termos" target="_blank" rel="noopener" className="font-bold underline">Termos de Uso</a> e a{" "}
                <a href="/privacidade" target="_blank" rel="noopener" className="font-bold underline">Política de Privacidade</a>.
              </p>
            )}

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {success && (
              <div
                role="status"
                className="flex items-start gap-2 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm font-medium text-green-700"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{success}</span>
              </div>
            )}

            {mode === "login" &&
              showResendVerification && (
                <button
                  type="button"
                  onClick={handleResendVerification}
                  disabled={isBusy}
                  className="min-h-12 w-full rounded-xl border-2 border-amber-500 bg-amber-50 px-4 py-3 text-sm font-bold text-amber-900 transition-all hover:bg-amber-100 disabled:pointer-events-none disabled:opacity-60 sm:min-h-14 sm:text-base"
                >
                  {resendingVerification ? (
                    <span className="flex items-center justify-center gap-2">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Reenviando confirmação...
                    </span>
                  ) : (
                    "Reenviar e-mail de confirmação"
                  )}
                </button>
              )}

            <button
              type="submit"
              disabled={isBusy}
              className="min-h-12 w-full rounded-xl border border-yellow-300 bg-linear-to-r from-amber-600 via-yellow-400 to-amber-600 px-4 py-3 text-sm font-bold text-stone-950 shadow-[0_0_22px_rgba(245,158,11,0.45)] transition-all duration-300 hover:scale-[1.01] hover:shadow-[0_0_30px_rgba(245,158,11,0.65)] active:scale-[0.99] disabled:pointer-events-none disabled:opacity-60 disabled:shadow-none sm:min-h-14 sm:text-base"
            >
              {loading ? (
                <span className="flex items-center justify-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Aguarde...
                </span>
              ) : mode === "register" ? (
                "Criar minha conta"
              ) : (
                "Entrar no Manual Católico"
              )}
            </button>
          </form>

          <div className="mt-5 text-center">
            <p className="text-sm text-stone-600">
              {mode === "register"
                ? "Já faz parte da nossa família?"
                : "Ainda não faz parte da nossa família?"}
            </p>

            <button
              type="button"
              disabled={isBusy}
              onClick={() =>
                selectMode(
                  mode === "register"
                    ? "login"
                    : "register"
                )
              }
              className="mt-1 font-bold text-amber-800 underline decoration-amber-400 underline-offset-4 transition-colors hover:text-amber-600 disabled:opacity-60"
            >
              {mode === "register"
                ? "Entrar na minha conta"
                : "Criar minha conta"}
            </button>
          </div>

          {onDismiss && (
            <div className="mt-4 text-center">
              <button
                type="button"
                onClick={onDismiss}
                disabled={isBusy}
                className="text-xs font-semibold text-stone-600 underline underline-offset-4 disabled:opacity-60"
              >
                Continuar sem entrar — liturgia, orações e artigos são livres
              </button>
            </div>
          )}

          <div className="mt-6 border-t border-stone-200 pt-5 text-center">
            <p className="font-serif text-sm italic text-stone-600 sm:text-base">
              “Eu sou o Caminho, a Verdade e a Vida.”
            </p>

            <p className="mt-1 text-xs font-bold uppercase tracking-widest text-amber-800">
              João 14,6
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}