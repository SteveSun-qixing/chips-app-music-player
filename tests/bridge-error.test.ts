import { describe, expect, it } from 'vitest';

import { getBridgeErrorSummary, isDialogOpenPermissionError } from '../src/runtime/bridge-error';

describe('getBridgeErrorSummary', () => {
  it('extracts code and message from bridge error object', () => {
    const summary = getBridgeErrorSummary({
      code: 'PERMISSION_DENIED',
      message: '缺少 dialog.open 权限'
    });

    expect(summary).toEqual({
      code: 'PERMISSION_DENIED',
      message: '缺少 dialog.open 权限'
    });
  });

  it('falls back to unknown message when error payload is empty', () => {
    expect(getBridgeErrorSummary(null)).toEqual({
      code: null,
      message: 'Unknown bridge error'
    });
  });
});

describe('isDialogOpenPermissionError', () => {
  it('returns true for explicit dialog.open permission rejection', () => {
    expect(
      isDialogOpenPermissionError({
        code: 'PERMISSION_DENIED',
        message: "权限不足: 缺少 'dialog.open'"
      })
    ).toBe(true);
  });

  it('returns true for nested permission metadata', () => {
    expect(
      isDialogOpenPermissionError({
        message: 'Bridge invoke failed',
        details: {
          error: {
            code: 'PERMISSION_NOT_DECLARED',
            message: 'dialog.open is not declared in manifest permissions'
          }
        }
      })
    ).toBe(true);
  });

  it('returns false for non-dialog permission rejection', () => {
    expect(
      isDialogOpenPermissionError({
        code: 'PERMISSION_DENIED',
        message: "权限不足: 缺少 'file.read'"
      })
    ).toBe(false);
  });
});
