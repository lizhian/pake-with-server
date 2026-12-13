import logger from '@/options/logger';
import type {
  PakeAppOptions,
  PakeCliOptions,
  PakeConfig,
  SupportedPlatform,
} from '@/types';
import { PakeError } from '@/utils/error';
import { ENHANCEMENT_DEFAULTS } from './options';

export interface EnhancementWindowConfig {
  traffic_light_x?: number;
  traffic_light_y?: number;
  drag_region_height?: number;
}

export interface ManagedServerConfig {
  host: string;
  port: number;
  command: string;
  timeout: number;
}

export interface EnhancementPakeConfig {
  server?: ManagedServerConfig;
  allow_open_path?: boolean;
}

function invalidInput(message: string, hint: string): never {
  throw new PakeError(message, { code: 'INVALID_INPUT', hint });
}

export function validateEnhancementOptions(
  options: PakeCliOptions,
  url: string,
): ManagedServerConfig | undefined {
  const {
    trafficLightX,
    trafficLightY,
    serverPort: port,
    serverCommand,
  } = options;
  if ((trafficLightX === undefined) !== (trafficLightY === undefined)) {
    invalidInput(
      '--traffic-light-x and --traffic-light-y must be provided together.',
      'Pass both coordinates or omit both.',
    );
  }

  const command = serverCommand?.trim();
  if (port === undefined && command === undefined) return;
  if (command === '') {
    invalidInput(
      '--server-command must not be empty.',
      'Pass the foreground command that starts the local web server.',
    );
  }
  if (port === undefined || command === undefined) {
    invalidInput(
      '--server-port and --server-command must be provided together.',
      'Pass both options to manage a local server, or omit both.',
    );
  }
  if (options.multiInstance) {
    invalidInput(
      '--server-port/--server-command cannot be used with --multi-instance.',
      'Use the default single-instance mode so one app process owns the managed server.',
    );
  }

  let target: URL;
  try {
    target = new URL(url);
  } catch {
    invalidInput(
      'Managed local servers require an HTTP or HTTPS URL.',
      `Use http://127.0.0.1:${port} or an equivalent loopback URL.`,
    );
  }

  const host = target.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (
    !['http:', 'https:'].includes(target.protocol) ||
    !['localhost', '127.0.0.1', '::1'].includes(host)
  ) {
    invalidInput(
      'Managed local servers require a loopback HTTP or HTTPS URL.',
      `Use http://127.0.0.1:${port}, http://localhost:${port}, or the IPv6 loopback equivalent.`,
    );
  }
  const effectivePort = Number(
    target.port || (target.protocol === 'https:' ? 443 : 80),
  );
  if (effectivePort !== port) {
    invalidInput(
      `Target URL port ${effectivePort} does not match --server-port ${port}.`,
      'Use the same port in the target URL and --server-port.',
    );
  }
  return { host, port, command, timeout: options.serverTimeout };
}

export function applyEnhancementConfig(
  options: PakeAppOptions,
  pake: PakeConfig,
  platform: SupportedPlatform,
): void {
  if (options.server) pake.server = options.server;
  else delete pake.server;
  if (options.allowOpenPath) pake.allow_open_path = true;
  else delete pake.allow_open_path;

  const window = pake.windows[0];
  const { trafficLightX, trafficLightY, dragRegionHeight } = options;
  if (dragRegionHeight !== ENHANCEMENT_DEFAULTS.dragRegionHeight) {
    window.drag_region_height = dragRegionHeight;
  }
  if (trafficLightX === undefined || trafficLightY === undefined) return;
  if (platform !== 'darwin') {
    logger.warn(
      '✼ --traffic-light-x/--traffic-light-y are only supported on macOS and will be ignored on this platform.',
    );
  } else if (!options.hideTitleBar) {
    logger.warn(
      '✼ --traffic-light-x/--traffic-light-y require --hide-title-bar and will be ignored.',
    );
  } else {
    window.traffic_light_x = trafficLightX;
    window.traffic_light_y = trafficLightY;
  }
}
