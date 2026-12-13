import { Command, InvalidArgumentError } from 'commander';
import { validateNumberInput } from '@/utils/validate';

export interface EnhancementCliOptions {
  trafficLightX?: number;
  trafficLightY?: number;
  dragRegionHeight: number;
  serverPort?: number;
  serverCommand?: string;
  serverTimeout: number;
  allowOpenPath: boolean;
}

export const ENHANCEMENT_DEFAULTS = {
  dragRegionHeight: 20,
  serverTimeout: 30,
  allowOpenPath: false,
} as const;

export const ENHANCEMENT_CONFIG = {
  stringKeys: ['serverCommand'],
  numberRanges: {
    serverPort: { min: 1, max: 65535, integer: true },
    serverTimeout: { min: 1, max: 3600, integer: true },
    trafficLightX: { min: 0 },
    trafficLightY: { min: 0 },
    dragRegionHeight: { min: 0 },
  },
} as const;

function integerOption(
  name: string,
  { min, max }: { min: number; max: number },
) {
  return (value: string) => {
    const parsed = Number(value);
    if (!Number.isInteger(parsed) || parsed < min || parsed > max) {
      throw new InvalidArgumentError(
        `${name} must be an integer between ${min} and ${max}.`,
      );
    }
    return parsed;
  };
}

export function addEnhancementOptions(command: Command): Command {
  const { serverPort, serverTimeout } = ENHANCEMENT_CONFIG.numberRanges;
  return command
    .option(
      '--traffic-light-x <number>',
      'macOS traffic light horizontal position',
      validateNumberInput,
    )
    .option(
      '--traffic-light-y <number>',
      'macOS traffic light vertical position',
      validateNumberInput,
    )
    .option(
      '--drag-region-height <number>',
      'Height of the draggable top strip in pixels',
      validateNumberInput,
      ENHANCEMENT_DEFAULTS.dragRegionHeight,
    )
    .option(
      '--server-port <number>',
      'Local server port to probe and manage',
      integerOption('Port', serverPort),
    )
    .option(
      '--server-command <string>',
      'Shell command that starts the local server',
    )
    .option(
      '--server-timeout <seconds>',
      'Seconds to wait for the local server',
      integerOption('Timeout', serverTimeout),
      ENHANCEMENT_DEFAULTS.serverTimeout,
    )
    .option(
      '--allow-open-path',
      'Allow app pages to open local paths with the system default application',
      ENHANCEMENT_DEFAULTS.allowOpenPath,
    );
}
