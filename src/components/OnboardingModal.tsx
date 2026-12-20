"use client";

import { SortingBoardLogo } from "@/components/SortingBoardLogo";
import { useFocusTrap } from "@/hooks/useFocusTrap";
import { useSortingBoardStore } from "@/store/sorting-board-store";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Building2, User, X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";

const ROLE_SUGGESTIONS = [
  "Product Manager",
  "Engineering Lead",
  "Founder",
  "Designer",
  "Operations",
];

const ORG_SIZES = ["1–10", "11–50", "51–250", "250+"];

function OnboardingDialogContent() {
  const userProfile = useSortingBoardStore((s) => s.userProfile);
  const completeOnboarding = useSortingBoardStore((s) => s.completeOnboarding);
  const setProfileModalOpen = useSortingBoardStore((s) => s.setProfileModalOpen);

  const [name, setName] = useState(userProfile.name);
  const [role, setRole] = useState(userProfile.role);
  const [orgSize, setOrgSize] = useState(userProfile.orgSize);

  const modalRef = useRef<HTMLDivElement | null>(null);
  useFocusTrap(true, modalRef);

  useEffect(() => {
    function handleEsc(e: KeyboardEvent) {
      if (e.key === "Escape") {
        if (userProfile.completedOnboarding) {
          setProfileModalOpen(false);
        } else {
          completeOnboarding({ name: "", role: "", orgSize: "" });
        }
      }
    }
    window.addEventListener("keydown", handleEsc);
    return () => window.removeEventListener("keydown", handleEsc);
  }, [userProfile.completedOnboarding, completeOnboarding, setProfileModalOpen]);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    completeOnboarding({ name, role, orgSize });
  }

  function handleSkip() {
    completeOnboarding({
      name: userProfile.name,
      role: userProfile.role,
      orgSize: userProfile.orgSize,
    });
  }

  return (
    <motion.div
      className="sb-onboard-backdrop"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.16 }}
      onClick={handleSkip}
    >
      <motion.div
        ref={modalRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="sb-onboard-title"
        className="sb-onboard-card"
        initial={{ opacity: 0, y: 12, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 8, scale: 0.98 }}
        transition={{ duration: 0.18 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sb-onboard-head">
          <div className="sb-onboard-brand">
            <SortingBoardLogo />
            <div>
              <h2 id="sb-onboard-title" className="sb-onboard-title">
                {userProfile.completedOnboarding
                  ? "Your Workspace Profile"
                  : "Personalize your dispatch"}
              </h2>
              <p className="sb-onboard-sub">
                Add your name and role to sign off follow-up emails, Slack updates, and markdown exports.
              </p>
            </div>
          </div>
          <button
            type="button"
            className="sb-icon-btn"
            onClick={handleSkip}
            aria-label="Close"
          >
            <X size={15} strokeWidth={1.5} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="sb-onboard-form">
          <div className="sb-onboard-field">
            <label htmlFor="sb-profile-name" className="sb-onboard-label">
              <User size={13} strokeWidth={1.5} />
              <span>Your name</span>
            </label>
            <input
              id="sb-profile-name"
              type="text"
              autoFocus
              placeholder="e.g., John Doe"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="sb-onboard-input"
            />
          </div>

          <div className="sb-onboard-field">
            <label htmlFor="sb-profile-role" className="sb-onboard-label">
              <span>Your role</span>
            </label>
            <input
              id="sb-profile-role"
              type="text"
              placeholder="e.g., Product Manager"
              value={role}
              onChange={(e) => setRole(e.target.value)}
              className="sb-onboard-input"
            />
            <div className="sb-onboard-chips">
              {ROLE_SUGGESTIONS.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setRole(item)}
                  className={`sb-onboard-chip ${
                    role === item ? "sb-onboard-chip-active" : ""
                  }`}
                >
                  {item}
                </button>
              ))}
            </div>
          </div>

          <div className="sb-onboard-field">
            <span className="sb-onboard-label">
              <Building2 size={13} strokeWidth={1.5} />
              <span>Organization size</span>
            </span>
            <div
              className="sb-onboard-segmented"
              role="radiogroup"
              aria-label="Organization size"
            >
              {ORG_SIZES.map((size) => (
                <button
                  key={size}
                  type="button"
                  role="radio"
                  aria-checked={orgSize === size}
                  onClick={() => setOrgSize(size)}
                  className={`sb-onboard-seg-btn ${
                    orgSize === size ? "sb-onboard-seg-active" : ""
                  }`}
                >
                  {size}
                </button>
              ))}
            </div>
          </div>

          <div className="sb-onboard-foot">
            <button
              type="button"
              onClick={handleSkip}
              className="sb-onboard-skip"
            >
              {userProfile.completedOnboarding ? "Cancel" : "Skip for now"}
            </button>
            <button type="submit" className="sb-onboard-submit">
              <span>Save &amp; Continue</span>
              <ArrowRight size={13} strokeWidth={1.6} />
            </button>
          </div>
        </form>
      </motion.div>
    </motion.div>
  );
}

export function OnboardingModal() {
  const isProfileModalOpen = useSortingBoardStore((s) => s.isProfileModalOpen);
  return (
    <AnimatePresence>
      {isProfileModalOpen ? <OnboardingDialogContent /> : null}
    </AnimatePresence>
  );
}
