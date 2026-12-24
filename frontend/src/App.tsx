import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { googleLogout } from "@react-oauth/google";
import { api, ApiError } from "./api";
import { AuthUser, Card, CardPayload, CardType, LockStatus } from "./types";
import { LoginView } from "./components/LoginView";
import { CardTile, daysUntilDay, getNextDueDateKey } from "./components/CardTile";

const CardModal = lazy(() =>
  import("./components/CardModal").then((m) => ({ default: m.CardModal }))
);
const AppLockModal = lazy(() =>
  import("./components/AppLockModal").then((m) => ({ default: m.AppLockModal }))
);
const LockScreen = lazy(() =>
  import("./components/LockScreen").then((m) => ({ default: m.LockScreen }))
);
const CardOffersModal = lazy(() =>
  import("./components/CardOffersModal").then((m) => ({ default: m.CardOffersModal }))
);
const OffersChatModal = lazy(() =>
  import("./components/OffersChatModal").then((m) => ({ default: m.OffersChatModal }))
);
import {
  ArrowDownIcon,
  CheckIcon,
  ChevronDownIcon,
  CloseIcon,
  DownloadIcon,
  FlowerSpinner,
  LockIcon,
  LogoutIcon,
  PlusIcon,
  SearchIcon,
  ShareIcon,
  SparklesIcon,
  WalletIcon,
} from "./components/Icons";

const LOCK_TIMEOUT_MS = 2 * 60 * 1000;
const DEFAULT_LOCK_STATUS: LockStatus = { hasMpin: false, hasPasskey: false, unlocked: true };

type FilterValue = "all" | CardType;

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const isStandalonePwa = () =>
  window.matchMedia("(display-mode: standalone)").matches ||
  (window.navigator as Navigator & { standalone?: boolean }).standalone === true;

const isIosDevice = () =>
  /iPad|iPhone|iPod/.test(navigator.userAgent) ||
  (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

const isMobileDevice = () =>
  /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || isIosDevice();

export default function App() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [cards, setCards] = useState<Card[]>([]);
  const [loadingCards, setLoadingCards] = useState(false);
  const [cardsError, setCardsError] = useState<string | null>(null);
  const [filter, setFilter] = useState<FilterValue>("all");
  const [search, setSearch] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [cardModalMounted, setCardModalMounted] = useState(false);
  const [editingCard, setEditingCard] = useState<Card | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Card | null>(null);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [avatarImgError, setAvatarImgError] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const [pullDistance, setPullDistance] = useState(0);
  const [pulling, setPulling] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const pullStartYRef = useRef<number | null>(null);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [iosInstallOpen, setIosInstallOpen] = useState(false);
  const [lockStatus, setLockStatus] = useState<LockStatus>(DEFAULT_LOCK_STATUS);
  const [appLockOpen, setAppLockOpen] = useState(false);
  const [offersTarget, setOffersTarget] = useState<Card | null>(null);
  const [offersChatOpen, setOffersChatOpen] = useState(false);
  const [offersChatMounted, setOffersChatMounted] = useState(false);
  const lastActiveAtRef = useRef<number>(Date.now());

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2200);
  }, []);

  const anyModalOpen =
    modalOpen ||
    Boolean(deleteTarget) ||
    logoutOpen ||
    iosInstallOpen ||
    appLockOpen ||
    Boolean(offersTarget) ||
    offersChatOpen;

  useEffect(() => {
    if (!anyModalOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [anyModalOpen]);

  useEffect(() => {
    if (modalOpen) setCardModalMounted(true);
  }, [modalOpen]);

  useEffect(() => {
    if (offersChatOpen) setOffersChatMounted(true);
  }, [offersChatOpen]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    setAvatarImgError(false);
  }, [user?.picture]);

  useEffect(() => {
    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    const handleInstalled = () => setInstallPrompt(null);
    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleInstalled);
    };
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);

  const lockNow = useCallback(() => {
    sessionStorage.removeItem("cc_unlocked");
    setCards([]);
    setModalOpen(false);
    setDeleteTarget(null);
    setLogoutOpen(false);
    setAppLockOpen(false);
    setOffersTarget(null);
    setOffersChatOpen(false);
    setOffersChatMounted(false);
    setMenuOpen(false);
    setLockStatus((prev) => (prev.hasMpin ? { ...prev, unlocked: false } : prev));
    void api.lockApp().catch(() => {});
  }, []);

  const loadCards = useCallback(async () => {
    setLoadingCards(true);
    setCardsError(null);
    try {
      const { cards: data } = await api.listCards();
      setCards(data);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setUser(null);
        setCards([]);
      } else if (err instanceof ApiError && err.status === 423) {
        lockNow();
      } else {
        setCardsError(err instanceof Error ? err.message : "Failed to load cards");
      }
    } finally {
      setLoadingCards(false);
    }
  }, [lockNow]);

  useEffect(() => {
    api
      .me()
      .then(({ user: currentUser, lock }) => {
        setUser(currentUser);
        if (lock.hasMpin && sessionStorage.getItem("cc_unlocked") !== "1") {
          setLockStatus({ ...lock, unlocked: false });
          void api.lockApp().catch(() => {});
        } else {
          setLockStatus(lock);
        }
      })
      .catch(() => {
        setUser(null);
      })
      .finally(() => {
        setCheckingAuth(false);
      });
  }, []);

  useEffect(() => {
    if (user && (!lockStatus.hasMpin || lockStatus.unlocked)) {
      void loadCards();
    }
  }, [user, lockStatus.hasMpin, lockStatus.unlocked, loadCards]);

  useEffect(() => {
    if (!user || !lockStatus.hasMpin || !lockStatus.unlocked) return;
    lastActiveAtRef.current = Date.now();

    const bumpActivity = () => {
      lastActiveAtRef.current = Date.now();
    };
    const checkIdleLock = () => {
      if (Date.now() - lastActiveAtRef.current >= LOCK_TIMEOUT_MS) {
        lockNow();
      }
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        checkIdleLock();
      }
    };

    const interval = window.setInterval(checkIdleLock, 15_000);
    window.addEventListener("pointerdown", bumpActivity, { passive: true });
    window.addEventListener("keydown", bumpActivity);
    window.addEventListener("touchstart", bumpActivity, { passive: true });
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener("pointerdown", bumpActivity);
      window.removeEventListener("keydown", bumpActivity);
      window.removeEventListener("touchstart", bumpActivity);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [user, lockStatus.hasMpin, lockStatus.unlocked, lockNow]);

  useEffect(() => {
    if (!user) return;
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        api.me().catch((err) => {
          if (err instanceof ApiError && err.status === 401) {
            setUser(null);
            setCards([]);
          }
        });
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [user]);

  const handleGoogleCredential = async (credential: string) => {
    if (!credential) {
      setAuthError("Google sign-in failed. Please try again.");
      return;
    }
    setAuthBusy(true);
    setAuthError(null);
    try {
      const { user: signedInUser, lock } = await api.loginWithGoogle(credential);
      sessionStorage.setItem("cc_unlocked", "1");
      setUser(signedInUser);
      setLockStatus(lock);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "Sign-in failed");
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogout = async () => {
    try {
      await api.logout();
    } catch {
      // Clear local session state even if network call fails
    }
    googleLogout();
    sessionStorage.removeItem("cc_unlocked");
    setLockStatus(DEFAULT_LOCK_STATUS);
    setAppLockOpen(false);
    setOffersTarget(null);
    setOffersChatOpen(false);
    setOffersChatMounted(false);
    setLogoutOpen(false);
    setMenuOpen(false);
    setModalOpen(false);
    setEditingCard(null);
    setDeleteTarget(null);
    setCards([]);
    setFilter("all");
    setSearch("");
    setUser(null);
  };

  const handleSaveCard = async (payload: CardPayload, editingId?: string) => {
    if (editingId) {
      const { card } = await api.updateCard(editingId, payload);
      setCards((prev) => prev.map((c) => (c.id === editingId ? card : c)));
      showToast("Card updated");
    } else {
      const { card } = await api.createCard(payload);
      setCards((prev) => [card, ...prev]);
      showToast("Card saved");
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await api.deleteCard(deleteTarget.id);
      setCards((prev) => prev.filter((c) => c.id !== deleteTarget.id));
      showToast("Card deleted");
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setUser(null);
        setCards([]);
      } else {
        setCardsError(err instanceof Error ? err.message : "Could not delete card");
      }
    } finally {
      setDeleteTarget(null);
    }
  };

  const handleTogglePaid = async (card: Card, paidForDueDate: string | null) => {
    try {
      const { card: updated } = await api.updateCard(card.id, {
        cardType: card.cardType,
        label: card.label,
        cardholderName: card.cardholderName,
        expiry: card.expiry,
        network: card.network,
        finish: card.finish,
        notes: card.notes,
        billDay: card.billDay,
        dueDay: card.dueDay,
        paidForDueDate,
      });
      setCards((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      showToast(paidForDueDate ? "Bill marked as paid" : "Bill marked as unpaid");
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setUser(null);
      } else {
        showToast(err instanceof Error ? err.message : "Could not update bill status");
      }
    }
  };

  const visibleCards = useMemo(() => {
    const query = search.trim().toLowerCase();
    const filtered = cards.filter((c) => {
      if (filter !== "all" && c.cardType !== filter) return false;
      if (!query) return true;
      return (
        c.cardholderName.toLowerCase().includes(query) ||
        c.label.toLowerCase().includes(query) ||
        c.network.toLowerCase().includes(query) ||
        c.last4.toLowerCase().includes(query) ||
        c.notes.toLowerCase().includes(query)
      );
    });

    const urgencyScore = (c: Card): number => {
      if (c.cardType === "Credit" && c.dueDay) {
        if (c.paidForDueDate === getNextDueDateKey(c.dueDay)) return 999;
        const d = daysUntilDay(c.dueDay);
        if (d <= 5) return d;
      }
      return 999;
    };

    return [...filtered].sort((a, b) => urgencyScore(a) - urgencyScore(b));
  }, [cards, filter, search]);

  if (checkingAuth) {
    return (
      <main className="center-state">
        <FlowerSpinner size={28} />
      </main>
    );
  }

  if (!user) {
    return (
      <LoginView
        onCredential={handleGoogleCredential}
        error={authError}
        busy={authBusy}
      />
    );
  }

  if (lockStatus.hasMpin && !lockStatus.unlocked) {
    return (
      <Suspense
        fallback={
          <main className="center-state">
            <FlowerSpinner size={28} />
          </main>
        }
      >
        <LockScreen
          user={user}
          hasPasskey={lockStatus.hasPasskey}
          onUnlocked={() => {
            sessionStorage.setItem("cc_unlocked", "1");
            lastActiveAtRef.current = Date.now();
            setLockStatus((prev) => ({ ...prev, unlocked: true }));
          }}
          onResetLock={(lock) => {
            sessionStorage.setItem("cc_unlocked", "1");
            lastActiveAtRef.current = Date.now();
            setLockStatus(lock);
            setAppLockOpen(true);
            showToast("MPIN reset. Set a new MPIN.");
          }}
          onSessionExpired={(message) => {
            sessionStorage.removeItem("cc_unlocked");
            setUser(null);
            setCards([]);
            setAuthError(message);
          }}
        />
      </Suspense>
    );
  }

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!isStandalonePwa() || anyModalOpen || loadingCards || refreshing) return;
    if (window.scrollY <= 0 && e.touches.length === 1) {
      pullStartYRef.current = e.touches[0].clientY;
      setPulling(true);
    } else {
      pullStartYRef.current = null;
      setPulling(false);
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (pullStartYRef.current === null || e.touches.length !== 1) return;
    if (window.scrollY > 0) {
      pullStartYRef.current = null;
      setPulling(false);
      setPullDistance(0);
      return;
    }
    const dy = e.touches[0].clientY - pullStartYRef.current;
    if (dy > 8) {
      setPullDistance(115 * (1 - Math.exp(-(dy - 8) / 140)));
    } else {
      setPullDistance(0);
    }
  };

  const handleTouchEnd = () => {
    if (pullStartYRef.current === null) return;
    pullStartYRef.current = null;
    setPulling(false);
    if (pullDistance >= 72 && !loadingCards && !refreshing) {
      setPullDistance(0);
      setRefreshing(true);
      void loadCards().finally(() => setRefreshing(false));
    } else {
      setPullDistance(0);
    }
  };

  const canInstall = !isStandalonePwa() && (Boolean(installPrompt) || isMobileDevice());

  const handleInstallClick = async () => {
    if (installPrompt) {
      await installPrompt.prompt();
      const { outcome } = await installPrompt.userChoice;
      if (outcome === "accepted") setInstallPrompt(null);
      return;
    }
    setIosInstallOpen(true);
  };

  return (
    <div
      className="app-shell"
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
    >
      <header className="top-header">
        <div className="top-header-inner">
          <a href="#top" className="brand">
            <span className="brand-mark">
              <WalletIcon size={20} />
            </span>
            <span className="brand-name">CC Manage</span>
          </a>

          <div className="header-actions" ref={menuRef}>
            {canInstall && (
              <button
                type="button"
                className="install-btn"
                onClick={() => void handleInstallClick()}
                aria-label="Install app"
                title="Add to Home Screen"
              >
                <DownloadIcon size={15} />
                <span>Install</span>
              </button>
            )}
            <div className="user-menu">
              <button
                type="button"
                className="avatar-trigger"
                aria-expanded={menuOpen}
                aria-haspopup="menu"
                aria-label="Account menu"
                onClick={() => setMenuOpen((prev) => !prev)}
              >
                <span className="avatar-circle">
                  {user.picture && !avatarImgError ? (
                    <img
                      src={user.picture}
                      alt={user.name || user.email}
                      referrerPolicy="no-referrer"
                      onError={() => setAvatarImgError(true)}
                    />
                  ) : (
                    (user.name || user.email).trim().charAt(0).toUpperCase()
                  )}
                </span>
                <ChevronDownIcon size={15} />
              </button>

              {menuOpen && (
                <div className="user-dropdown" role="menu">
                  <div className="user-dropdown-info">
                    <p className="user-dropdown-name">{user.name}</p>
                    <p className="user-dropdown-email">{user.email}</p>
                  </div>
                  <div className="user-dropdown-divider" />
                  <button
                    type="button"
                    role="menuitem"
                    className="user-dropdown-item"
                    onClick={() => {
                      setMenuOpen(false);
                      setAppLockOpen(true);
                    }}
                  >
                    <LockIcon size={15} />
                    <span>App Lock</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className="user-dropdown-item"
                    onClick={() => {
                      setMenuOpen(false);
                      setLogoutOpen(true);
                    }}
                  >
                    <LogoutIcon size={15} />
                    <span>Log Out</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      <main className="main-content" id="top">
        {isStandalonePwa() && (
          <div
            className={`pull-indicator ${pulling ? "is-pulling" : ""}`}
            style={{
              height: refreshing ? "56px" : `${Math.round(pullDistance)}px`,
              opacity: refreshing ? 1 : Math.min(1, pullDistance / 40),
            }}
            aria-hidden={!refreshing && pullDistance === 0}
          >
            {refreshing ? (
              <FlowerSpinner />
            ) : (
              <>
                <span className={`pull-arrow ${pullDistance >= 82 ? "is-ready" : ""}`}>
                  <ArrowDownIcon />
                </span>
                <span>{pullDistance >= 82 ? "Release to refresh" : "Pull to refresh"}</span>
              </>
            )}
          </div>
        )}
        <section className="page-hero">
          <div>
            <h1 className="page-title">My Cards</h1>
            <p className="page-subtitle">
              Your saved Credit and Debit cards. Details stay masked until you reveal or copy them.
            </p>
          </div>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              setEditingCard(null);
              setModalOpen(true);
            }}
          >
            <PlusIcon size={18} />
            <span>Add Card</span>
          </button>
        </section>

        <section className="filter-row">
          <div className="filter-controls">
            <div role="tablist" aria-label="Filter cards by type" className="segmented">
              {(
                [
                  { value: "all", label: "All Cards" },
                  { value: "Credit", label: "Credit" },
                  { value: "Debit", label: "Debit" },
                ] as { value: FilterValue; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.value}
                  type="button"
                  role="tab"
                  aria-selected={filter === tab.value}
                  className={`segmented-tab ${filter === tab.value ? "is-active" : ""}`}
                  onClick={() => setFilter(tab.value)}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              className="offers-btn"
              onClick={() => setOffersChatOpen(true)}
            >
              <SparklesIcon size={15} />
              <span>Offers</span>
            </button>

            <div className="search-box">
              <span className="search-icon">
                <SearchIcon size={15} />
              </span>
              <input
                type="text"
                className="search-input"
                aria-label="Search cards"
                placeholder="Search label, name, card last 4 digits, notes..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              {search && (
                <button
                  type="button"
                  className="search-clear"
                  aria-label="Clear search"
                  onClick={() => setSearch("")}
                >
                  <CloseIcon size={13} />
                </button>
              )}
            </div>
          </div>

          <p className="card-count">
            {loadingCards ? (
              <FlowerSpinner size={15} />
            ) : (
              `Showing ${visibleCards.length} ${visibleCards.length === 1 ? "card" : "cards"}`
            )}
          </p>
        </section>

        {cardsError && (
          <div className="error-banner" role="alert">
            {cardsError}
          </div>
        )}

        {loadingCards ? (
          <section className="cards-grid" aria-busy="true" aria-label="Loading cards">
            <div className="card-skeleton" />
            <div className="card-skeleton" />
          </section>
        ) : visibleCards.length === 0 && search.trim() ? (
          <section className="empty-search" role="status">
            <h2 className="empty-search-title">Not Found</h2>
            <p className="empty-search-desc">
              No cards match &ldquo;{search.trim()}&rdquo;.
            </p>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setSearch("")}
            >
              Clear search
            </button>
          </section>
        ) : (
          <section className="cards-grid">
            {visibleCards.map((card) => (
              <CardTile
                key={card.id}
                card={card}
                onEdit={(c) => {
                  setEditingCard(c);
                  setModalOpen(true);
                }}
                onDelete={(c) => setDeleteTarget(c)}
                onTogglePaid={handleTogglePaid}
                onOpenOffers={setOffersTarget}
                onToast={showToast}
              />
            ))}

            <div
              role="button"
              tabIndex={0}
              className="add-card-slot"
              onClick={() => {
                setEditingCard(null);
                setModalOpen(true);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  setEditingCard(null);
                  setModalOpen(true);
                }
              }}
            >
              <span className="add-slot-circle">
                <PlusIcon size={24} />
              </span>
              <h2 className="add-slot-title">Add New Card</h2>
              <p className="add-slot-desc">Store a Credit or Debit card</p>
            </div>
          </section>
        )}
      </main>

      <footer className="app-footer">
        <p className="app-footer-security">
          <LockIcon size={13} />
          <span>AES-256 encrypted · Private to your account</span>
        </p>
        <p className="app-footer-credit">Developed by Ankit</p>
      </footer>

      {cardModalMounted && (
        <Suspense fallback={null}>
          <CardModal
            open={modalOpen}
            editingCard={editingCard}
            onClose={() => setModalOpen(false)}
            onSave={handleSaveCard}
          />
        </Suspense>
      )}

      {appLockOpen && (
        <Suspense fallback={null}>
          <AppLockModal
            open={appLockOpen}
            user={user}
            lockStatus={lockStatus}
            onClose={() => setAppLockOpen(false)}
            onLockUpdated={setLockStatus}
            onLockNow={lockNow}
            onSessionExpired={(message) => {
              sessionStorage.removeItem("cc_unlocked");
              setUser(null);
              setCards([]);
              setAuthError(message);
            }}
            onToast={showToast}
          />
        </Suspense>
      )}

      {offersTarget && (
        <Suspense fallback={null}>
          <CardOffersModal
            card={offersTarget}
            onClose={() => setOffersTarget(null)}
            onSessionExpired={(message) => {
              sessionStorage.removeItem("cc_unlocked");
              setUser(null);
              setCards([]);
              setAuthError(message);
            }}
            onLocked={lockNow}
          />
        </Suspense>
      )}

      {offersChatMounted && (
        <Suspense fallback={null}>
          <OffersChatModal
            open={offersChatOpen}
            onClose={() => setOffersChatOpen(false)}
            onSessionExpired={(message) => {
              sessionStorage.removeItem("cc_unlocked");
              setUser(null);
              setCards([]);
              setAuthError(message);
            }}
            onLocked={lockNow}
          />
        </Suspense>
      )}

      {deleteTarget && (
        <div
          className="modal-backdrop"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="delete-dialog-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDeleteTarget(null);
          }}
        >
          <div className="modal-panel modal-panel-sm">
            <h2 id="delete-dialog-title" className="modal-title">
              Delete {deleteTarget.label}?
            </h2>
            <p className="modal-desc">
              This removes the card ending in {deleteTarget.last4} permanently.
            </p>
            <footer className="modal-footer-plain">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setDeleteTarget(null)}
              >
                Cancel
              </button>
              <button type="button" className="btn btn-danger" onClick={confirmDelete}>
                Delete
              </button>
            </footer>
          </div>
        </div>
      )}

      {logoutOpen && (
        <div
          className="modal-backdrop"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="logout-dialog-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setLogoutOpen(false);
          }}
        >
          <div className="modal-panel modal-panel-sm">
            <div className="modal-top-row">
              <h2 id="logout-dialog-title" className="modal-title">
                Log out of CC Manage?
              </h2>
              <button
                type="button"
                className="modal-close"
                onClick={() => setLogoutOpen(false)}
                aria-label="Close dialog"
              >
                <CloseIcon />
              </button>
            </div>
            <p className="modal-desc">
              Your stored card details remain safely encrypted in your vault.
            </p>
            <footer className="modal-footer-plain">
              {lockStatus.hasMpin && (
                <button type="button" className="btn btn-secondary" onClick={lockNow}>
                  <LockIcon size={15} />
                  <span>Lock App</span>
                </button>
              )}
              <button type="button" className="btn btn-primary" onClick={handleLogout}>
                Log Out
              </button>
            </footer>
          </div>
        </div>
      )}

      {iosInstallOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ios-install-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIosInstallOpen(false);
          }}
        >
          <div className="modal-panel modal-panel-sm">
            <h2 id="ios-install-title" className="modal-title">
              Add CC Manage to Home Screen
            </h2>
            {isIosDevice() ? (
              <ol className="ios-install-steps">
                <li>
                  Tap the{" "}
                  <span className="ios-share-inline">
                    <ShareIcon size={15} /> Share
                  </span>{" "}
                  button in Safari&apos;s toolbar.
                </li>
                <li>
                  Scroll down and tap <strong>Add to Home Screen</strong>.
                </li>
              </ol>
            ) : (
              <ol className="ios-install-steps">
                <li>
                  Tap your browser&apos;s menu button (<strong>⋮</strong> or <strong>≡</strong>).
                </li>
                <li>
                  Tap <strong>Add to Home screen</strong> or <strong>Install app</strong>.
                </li>
              </ol>
            )}
            <footer className="modal-footer-plain">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setIosInstallOpen(false)}
              >
                Got it
              </button>
            </footer>
          </div>
        </div>
      )}

      {toast && (
        <div className="toast" role="status" aria-live="polite">
          <span className="toast-icon">
            <CheckIcon size={16} />
          </span>
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
