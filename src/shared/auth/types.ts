export type EstadoAuth =
  | "inicializando"
  | "sin_sesion"
  | "sin_acceso"
  | "error"
  | "autenticado";

type CodigoErrorAuth =
  | "cookies_bloqueadas"
  | "red_o_cors"
  | "configuracion"
  | "desconocido";

export interface DetalleErrorAuth {
  codigo: CodigoErrorAuth;
  titulo: string;
  descripcion: string;
  sugerencias: string[];
  detalleTecnico?: string;
}

export interface PerfilUsuarioCorporativo {
  readonly nombreCompleto?: string;
  readonly primerNombre?: string;
  readonly apellido?: string;
  readonly fotoUrl?: string;
  readonly cargo?: string;
  readonly compania?: string;
  readonly codigoEmpleado?: string;
  readonly codigoCiudad?: string;
  readonly telefono?: string;
  readonly emailVerificado?: boolean;
}

export interface SesionCorporativa {
  estadoAuth: EstadoAuth;
  email: string;
  terminal: string | number;
  perfil?: PerfilUsuarioCorporativo;
  errorAuth: DetalleErrorAuth | null;
  cerrarSesion: () => void;
  iniciarSesion: () => Promise<void>;
  reintentar: () => void;
}
