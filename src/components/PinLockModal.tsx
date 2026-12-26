import React, { useState, useRef, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Lock, Unlock, Key, Eye, EyeOff, ShieldCheck, AlertCircle } from "@/components/shared/AppIcon";
import { useTranslation } from "@/hooks/useTranslation";
import { useAppSettings } from "@/hooks/useAppSettings";
import { Note } from "@/hooks/useNotes";
import { getRemainingLockoutSeconds, recordFailedPinAttempt, clearPinLockout } from "@/lib/pinLockout";

export type PinLockModalMode = "set" | "remove" | "change";

interface PinLockModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  note: Note | null;
  mode: PinLockModalMode;
  onConfirmSetPin: (noteId: string, pin: string) => Promise<void>;
  onConfirmRemovePin: (noteId: string, pin: string) => Promise<void>;
  onConfirmChangePin: (noteId: string, currentPin: string, newPin: string) => Promise<void>;
}

export const PinLockModal: React.FC<PinLockModalProps> = ({
  open,
  onOpenChange,
  note,
  mode,
  onConfirmSetPin,
  onConfirmRemovePin,
  onConfirmChangePin,
}) => {
  const { t } = useTranslation();
  const { settings } = useAppSettings();

  const [currentPin, setCurrentPin] = useState("");
  const [pin, setPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [showPin, setShowPin] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setCurrentPin("");
      setPin("");
      setConfirmPin("");
      setError(null);
      setLoading(false);
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  }, [open, mode]);

  if (!note) return null;

  const handleDigitsOnly = (val: string, maxLen = 6) => {
    return val.replace(/\D/g, "").slice(0, maxLen);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === "set") {
      if (pin.length !== 6) {
        setError(t("pinLock.pinLengthError"));
        return;
      }
      if (pin !== confirmPin) {
        setError(t("pinLock.pinMismatch"));
        return;
      }

      setLoading(true);
      try {
        await onConfirmSetPin(note.id, pin);
        onOpenChange(false);
      } catch (err: any) {
        setError(err.message || t("pinLock.setPinFailed"));
      } finally {
        setLoading(false);
      }
    } else if (mode === "remove") {
      const remaining = getRemainingLockoutSeconds(note.id);
      if (remaining > 0) {
        setError(
          t("pinLock.tooManyFailedAttemptsPlease", { remaining })
        );
        return;
      }

      if (currentPin.length !== 6) {
        setError(t("pinLock.pinLengthError"));
        return;
      }

      setLoading(true);
      try {
        await onConfirmRemovePin(note.id, currentPin);
        clearPinLockout(note.id);
        onOpenChange(false);
      } catch (err: any) {
        if (err.message === "INCORRECT_PIN") {
          const { lockoutSeconds: lockout } = recordFailedPinAttempt(note.id);
          if (lockout > 0) {
            setError(
              t("pinLock.tooManyFailedAttemptsPlease2", { lockout })
            );
          } else {
            setError(t("pinLock.incorrectPin"));
          }
        } else {
          setError(err.message || t("pinLock.removePinFailed"));
        }
      } finally {
        setLoading(false);
      }
    } else if (mode === "change") {
      const remaining = getRemainingLockoutSeconds(note.id);
      if (remaining > 0) {
        setError(
          t("pinLock.tooManyFailedAttemptsPlease", { remaining })
        );
        return;
      }

      if (currentPin.length !== 6) {
        setError(t("pinLock.pinLengthError"));
        return;
      }
      if (pin.length !== 6) {
        setError(t("pinLock.pinLengthError"));
        return;
      }
      if (pin !== confirmPin) {
        setError(t("pinLock.pinMismatch"));
        return;
      }

      setLoading(true);
      try {
        await onConfirmChangePin(note.id, currentPin, pin);
        clearPinLockout(note.id);
        onOpenChange(false);
      } catch (err: any) {
        if (err.message === "INCORRECT_PIN") {
          const { lockoutSeconds: lockout } = recordFailedPinAttempt(note.id);
          if (lockout > 0) {
            setError(
              t("pinLock.tooManyFailedAttemptsPlease2", { lockout })
            );
          } else {
            setError(t("pinLock.incorrectPin"));
          }
        } else {
          setError(err.message || t("pinLock.changePinFailed"));
        }
      } finally {
        setLoading(false);
      }
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[424px] rounded-2xl">
        <DialogHeader>
          <DialogTitle>
            {mode === "set"
              ? t("pinLock.lockTitle")
              : mode === "remove"
              ? t("pinLock.removeLockTitle")
              : t("pinLock.changePinTitle")}
          </DialogTitle>
          <DialogDescription>
            {mode === "set"
              ? t("pinLock.lockDesc")
              : mode === "remove"
              ? t("pinLock.removeLockDesc")
              : t("pinLock.changePinDesc")}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-3.5 py-1">
          {mode === "change" || mode === "remove" ? (
            <div>
              <label htmlFor="pin-lock-current" className="mb-2 block text-[13px] font-medium text-foreground">
                {t("pinLock.currentPin")}
              </label>
              <input
                id="pin-lock-current"
                ref={inputRef}
                type={showPin ? "text" : "password"}
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={6}
                value={currentPin}
                onChange={(e) => setCurrentPin(handleDigitsOnly(e.target.value))}
                placeholder="••••••"
                className="h-9 w-full rounded-xl border border-border bg-background px-3.5 py-2 text-[13px] text-foreground tracking-widest outline-none focus:border-primary focus-visible:border-primary focus-visible:ring-0 transition-colors"
                autoComplete="off"
              />
            </div>
          ) : null}

          {mode === "set" || mode === "change" ? (
            <>
              <div>
                <label htmlFor="pin-lock-pin" className="mb-2 block text-[13px] font-medium text-foreground">
                  {mode === "change" ? (t("pinLock.newPin")) : (t("pinLock.enterPin"))}
                </label>
                <input
                  id="pin-lock-pin"
                  ref={mode === "set" ? inputRef : undefined}
                  type={showPin ? "text" : "password"}
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={6}
                  value={pin}
                  onChange={(e) => setPin(handleDigitsOnly(e.target.value))}
                  placeholder="••••••"
                  className="h-9 w-full rounded-xl border border-border bg-background px-3.5 py-2 text-[13px] text-foreground tracking-widest outline-none focus:border-primary focus-visible:border-primary focus-visible:ring-0 transition-colors"
                  autoComplete="off"
                />
              </div>

              <div>
                <label htmlFor="pin-lock-confirm" className="mb-2 block text-[13px] font-medium text-foreground">
                  {mode === "change" ? (t("pinLock.confirmNewPin")) : (t("pinLock.confirmPin"))}
                </label>
                <input
                  id="pin-lock-confirm"
                  type={showPin ? "text" : "password"}
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={6}
                  value={confirmPin}
                  onChange={(e) => setConfirmPin(handleDigitsOnly(e.target.value))}
                  placeholder="••••••"
                  className="h-9 w-full rounded-xl border border-border bg-background px-3.5 py-2 text-[13px] text-foreground tracking-widest outline-none focus:border-primary focus-visible:border-primary focus-visible:ring-0 transition-colors"
                  autoComplete="off"
                />
              </div>
            </>
          ) : null}

          <div className="flex items-center justify-between pt-0.5">
            <button
              type="button"
              onClick={() => setShowPin(!showPin)}
              className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1.5 cursor-pointer select-none transition-colors"
            >
              {showPin ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              <span>{showPin ? (t("pinLock.hidePin")) : (t("pinLock.showPin"))}</span>
            </button>
            <span className="text-[11px] text-muted-foreground/70">AES-GCM 256-bit</span>
          </div>

          {error && (
            <div className="p-2.5 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-xs flex items-center gap-2 luno-bar-enter">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={loading}
            >
              {t("common.cancel")}
            </Button>
            <Button
              type="submit"
              disabled={loading}
            >
              {loading ? (
                <span>...</span>
              ) : mode === "set" ? (
                t("pinLock.setPinBtn")
              ) : mode === "remove" ? (
                t("pinLock.removeLockBtn")
              ) : (
                t("pinLock.changePinBtn")
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
