import os from 'node:os';
import path from 'node:path';
import { Command } from 'commander';
import fsExtra from 'fs-extra';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import WinBuilder from '@/builders/WinBuilder';
import { DEFAULT_PAKE_OPTIONS } from '@/defaults';
import {
  applyEnhancementConfig,
  validateEnhancementOptions,
} from '@/extensions/enhancements';
import { addEnhancementOptions } from '@/extensions/options';
import { getCliProgram } from '@/helpers/cli-program';
import { loadConfigFile } from '@/helpers/config-file';
import type { PakeAppOptions, PakeCliOptions, PakeConfig } from '@/types';

vi.mock('@/utils/dir', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/utils/dir')>()),
  npmDirectory: process.cwd(),
}));

const url = 'http://127.0.0.1:8123';
const managed = { serverPort: 8123, serverCommand: 'test-server' };

function options(
  overrides: Partial<PakeCliOptions> = {},
  target = url,
): PakeAppOptions {
  const cli = { ...DEFAULT_PAKE_OPTIONS, ...overrides };
  return {
    ...cli,
    identifier: 'com.pake.test',
    server: validateEnhancementOptions(cli, target),
  };
}

describe('enhancement inputs', () => {
  const program = getCliProgram();
  const keys = new Set(program.options.map((option) => option.attributeName()));
  let directory: string;
  beforeAll(async () => {
    directory = await fsExtra.mkdtemp(
      path.join(os.tmpdir(), 'pake-enhancement-'),
    );
  });
  afterAll(() => fsExtra.remove(directory));

  async function load(values: object) {
    const file = path.join(directory, 'app.json');
    await fsExtra.outputJSON(file, values);
    return (await loadConfigFile(file, keys)).options;
  }

  it('shares CLI and config fields and preserves explicit CLI sources', async () => {
    const values = {
      ...managed,
      serverTimeout: 45,
      trafficLightX: 2,
      trafficLightY: 6,
      dragRegionHeight: 10,
    };
    expect(await load(values)).toEqual(values);
    program.parseOptions([
      '--server-port',
      '8123',
      '--server-command',
      'test-server',
      '--server-timeout',
      '60',
      '--traffic-light-x',
      '2',
      '--traffic-light-y',
      '6',
      '--drag-region-height',
      '10',
    ]);
    expect(program.opts()).toMatchObject({ ...values, serverTimeout: 60 });
    expect(program.getOptionValueSource('serverTimeout')).toBe('cli');
  });

  it.each([false, true])(
    'reads the open-path opt-in (%s) from CLI and config',
    async (enabled) => {
      const command = addEnhancementOptions(new Command());
      command.parse(enabled ? ['--allow-open-path'] : [], { from: 'user' });
      expect(command.opts().allowOpenPath).toBe(enabled);
      expect(command.getOptionValueSource('allowOpenPath')).toBe(
        enabled ? 'cli' : 'default',
      );
      expect(command.helpInformation()).toContain('--allow-open-path');
      expect(await load({ allowOpenPath: enabled })).toEqual({
        allowOpenPath: enabled,
      });
    },
  );

  it.each([
    [{ serverPort: 8123.5 }, /must be an integer/],
    [{ serverTimeout: '30' }, /must be of type number/],
    [{ serverTimeout: 3601 }, /1-3600/],
    [{ serverCommand: false }, /must be of type string/],
    [{ trafficLightX: '2' }, /must be of type number/],
    [{ trafficLightY: -1 }, />= 0/],
    [{ dragRegionHeight: -1 }, />= 0/],
    [{ allowOpenPath: 'true' }, /must be of type boolean/],
  ] as const)('rejects invalid config %j', async (invalid, message) => {
    await expect(load(invalid)).rejects.toMatchObject({
      code: 'INVALID_INPUT',
      message: expect.stringMatching(message),
    });
  });

  it.each([
    ['--server-port', '1.5', /between 1 and 65535/],
    ['--server-timeout', '3601', /between 1 and 3600/],
  ] as const)('checks %s through Commander', (flag, value, message) => {
    const command = addEnhancementOptions(new Command())
      .exitOverride()
      .configureOutput({ writeErr: () => {} });
    expect(() => command.parseOptions([flag, value])).toThrow(message);
  });
});

describe('enhancement configuration', () => {
  it('uses one resolved server for feature selection and runtime config', () => {
    const config = { windows: [{}] } as PakeConfig;
    const enabled = options({ ...managed, serverCommand: '  test-server  ' });
    applyEnhancementConfig(enabled, config, 'darwin');
    expect(new WinBuilder(enabled)['getBuildFeatures']()).toContain(
      'managed-server',
    );
    expect(config.server).toEqual({
      host: '127.0.0.1',
      port: 8123,
      command: 'test-server',
      timeout: 30,
    });

    const ordinary = options();
    applyEnhancementConfig(ordinary, config, 'darwin');
    expect(new WinBuilder(ordinary)['getBuildFeatures']()).not.toContain(
      'managed-server',
    );
    expect(config).toEqual({ windows: [{}] });
  });

  it('keeps path grants independent of the server and clears stale grants', () => {
    const config = { windows: [{}] } as PakeConfig;
    applyEnhancementConfig(options({ allowOpenPath: true }), config, 'linux');
    expect(config).toEqual({ windows: [{}], allow_open_path: true });
    applyEnhancementConfig(options(), config, 'win32');
    expect(config).toEqual({ windows: [{}] });
  });

  it('handles implicit ports and IPv6', () => {
    expect(
      options({ ...managed, serverPort: 443 }, 'https://[::1]').server?.host,
    ).toBe('::1');
    expect(
      options({ ...managed, serverPort: 80 }, 'http://localhost').server?.host,
    ).toBe('localhost');
  });

  it.each([
    [{ serverPort: 8123 }, url, /must be provided together/],
    [{ serverCommand: 'server' }, url, /must be provided together/],
    [{ ...managed, serverCommand: '  ' }, url, /must not be empty/],
    [
      { ...managed, multiInstance: true },
      url,
      /cannot be used with --multi-instance/,
    ],
    [managed, 'https://example.com:8123', /loopback/],
    [managed, 'http://localhost:8124', /does not match/],
    [managed, 'index.html', /HTTP or HTTPS/],
    [{ trafficLightX: 2 }, url, /must be provided together/],
  ] as const)('rejects invalid options %j for %s', (input, target, message) => {
    expect(() => options(input, target)).toThrow(message);
  });

  it('applies coordinates only to macOS overlay windows and accepts zero drag height', () => {
    const custom = options({
      hideTitleBar: true,
      trafficLightX: 2,
      trafficLightY: 6,
      dragRegionHeight: 0,
    });
    const config = { windows: [{}] } as PakeConfig;
    applyEnhancementConfig(custom, config, 'darwin');
    expect(config.windows[0]).toEqual({
      traffic_light_x: 2,
      traffic_light_y: 6,
      drag_region_height: 0,
    });
    const other = { windows: [{}] } as PakeConfig;
    applyEnhancementConfig(custom, other, 'win32');
    applyEnhancementConfig({ ...custom, hideTitleBar: false }, other, 'darwin');
    expect(other.windows[0]).toEqual({ drag_region_height: 0 });
  });
});
