import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import { LAB_IDS } from "../src/curriculum/schema.ts";

describe("Firestore Rules & Blueprint Integrity", () => {
  const rulesText = fs.readFileSync(path.resolve(process.cwd(), "firestore.rules"), "utf-8");
  const blueprint = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), "firebase-blueprint.json"), "utf-8"),
  );

  it("enforces global default-deny catch-all and rules_version 2", () => {
    expect(rulesText).toContain("rules_version = '2';");
    expect(rulesText).toContain("match /{document=**}");
    expect(rulesText).toContain("allow read, write: if false;");
  });

  it("covers all blueprint collections with strict validation helpers", () => {
    const paths = Object.keys(blueprint.firestore);
    expect(paths).toContain("/users/{userId}");
    expect(paths).toContain("/users/{userId}/mastery/{topicSlug}");
    expect(paths).toContain("/users/{userId}/credit_ledger/{ledgerId}");
    expect(paths).toContain("/users/{userId}/saved_lessons/{lessonId}");

    expect(rulesText).toContain("isValidUserProfile(");
    expect(rulesText).toContain("isValidTopicMastery(");
    expect(rulesText).toContain("isValidCreditLedgerEntry(");
    expect(rulesText).toContain("isValidSavedLesson(");
  });

  it("enforces PII isolation, server-owned credits, and bounded lists", () => {
    expect(rulesText).toContain("allow list: if false;");
    expect(rulesText).toContain(
      "incoming().creditBalanceMillicredits == existing().creditBalanceMillicredits",
    );
    expect(rulesText).toContain("data.evidencePassed.size() <= 20");
    expect(rulesText).toContain("data.beats.size() <= 8");
    expect(rulesText).toContain("request.auth.token.email_verified == true");
    // Credit ledger writes are server-only, so terminal entries cannot be reopened by clients.
    const ledgerBlock = rulesText.slice(rulesText.indexOf("match /credit_ledger/{ledgerId}"));
    expect(ledgerBlock).toContain("allow create: if false;");
    expect(ledgerBlock).toContain("allow update: if false;");
    expect(ledgerBlock).toContain("allow delete: if false;");
  });

  it("documents every synced workspace and public-share collection in the blueprint", () => {
    const paths = Object.keys(blueprint.firestore);
    expect(paths).toContain("/users/{userId}/notes/{topicId}");
    expect(paths).toContain("/users/{userId}/custom_topics/{topicId}");
    expect(paths).toContain("/public_shares/{shareId}");
    expect(paths).toContain("/share_ownership/{shareId}");
    for (const entity of ["Note", "CustomTopic", "PublicShare", "ShareOwnership"]) {
      expect(blueprint.entities[entity], entity).toBeTruthy();
    }

    // Mastery review scheduling fields, purchase ledger kind, and saved lab snapshots.
    const masteryProps = blueprint.entities.TopicMastery.properties;
    expect(masteryProps).toHaveProperty("lastMasteredAt");
    expect(masteryProps).toHaveProperty("nextReviewAt");
    expect(masteryProps).toHaveProperty("reviewCount");
    expect(blueprint.entities.CreditLedgerEntry.properties.kind.enum).toContain("purchase");
    expect(blueprint.entities.SavedLesson.properties).toHaveProperty("initialLabSnapshot");

    // Public share projections must not expose owner uid on the publicly served document.
    const publicShareProps = blueprint.entities.PublicShare.properties;
    expect(publicShareProps).toHaveProperty("projectionJson");
    expect(publicShareProps).not.toHaveProperty("ownerUid");
    expect(blueprint.entities.ShareOwnership.properties).toHaveProperty("ownerUid");
  });

  it("extends owner-only verified rules to notes and custom topics with bounded payloads", () => {
    expect(rulesText).toContain("function isValidTopicKey(");
    expect(rulesText).toContain("function isValidNote(");
    expect(rulesText).toContain("function isValidCustomTopic(");
    expect(rulesText).toContain("function isValidLabSnapshot(");

    const notesBlock = rulesText.slice(
      rulesText.indexOf("match /notes/{topicId}"),
      rulesText.indexOf("match /custom_topics/{topicId}"),
    );
    expect(notesBlock).toContain("allow get: if isValidTopicKey(topicId) && isOwner(userId);");
    expect(notesBlock).toContain("isVerifiedOwner(userId)");
    expect(notesBlock).toContain("isValidNote(incoming(), userId, topicId)");
    expect(notesBlock).toContain("incoming().createdAt == request.time");
    expect(notesBlock).toContain("incoming().updatedAt == request.time");
    expect(notesBlock).toContain(
      "incoming().diff(existing()).affectedKeys().hasOnly(['note', 'updatedAt'])",
    );
    expect(rulesText).toContain("data.note is string && data.note.size() <= 8000");

    const customTopicsBlock = rulesText.slice(
      rulesText.indexOf("match /custom_topics/{topicId}"),
      rulesText.indexOf("// Public share links"),
    );
    expect(customTopicsBlock).toContain("isValidCustomTopic(incoming(), userId, topicId)");
    expect(customTopicsBlock).toContain("isVerifiedOwner(userId)");
    expect(customTopicsBlock).toContain("incoming().updatedAt == request.time");
    expect(customTopicsBlock).toContain(
      "incoming().diff(existing()).affectedKeys().hasOnly(['topic', 'dependencies', 'updatedAt'])",
    );
    expect(rulesText).toContain("data.dependencies is list && data.dependencies.size() <= 10");
    expect(rulesText).toContain(
      "data.topic.subject in ['python', 'math', 'science', 'cs', 'general']",
    );
    // The custom-topic lab allowlist must stay aligned with the schema enum.
    const allowlistMatch = rulesText.match(/data\.topic\.labId in \[([^\]]+)\]/);
    expect(allowlistMatch).toBeTruthy();
    const rulesLabIds = (allowlistMatch?.[1] ?? "")
      .split(",")
      .map((entry) => entry.trim().replace(/^['"]|['"]$/g, ""))
      .filter(Boolean);
    expect(rulesLabIds.sort()).toEqual([...LAB_IDS].sort());
    for (const labId of LAB_IDS) {
      expect(rulesText).toContain(labId);
    }
  });

  it("allows the new mastery scheduling fields, purchase ledger kind, and saved lab snapshots", () => {
    expect(rulesText).toContain("data.keys().hasOnly(['userId', 'topicId', 'topicSlug', 'status', 'evidencePassed', 'failedAssessmentAttempts', 'lastMasteredAt', 'nextReviewAt', 'reviewCount', 'createdAt', 'updatedAt'])");
    expect(rulesText).toContain("!('lastMasteredAt' in data) || isIsoTimestampString(data.lastMasteredAt)");
    expect(rulesText).toContain("!('nextReviewAt' in data) || isIsoTimestampString(data.nextReviewAt)");
    expect(rulesText).toContain("!('reviewCount' in data) || (data.reviewCount is int && data.reviewCount >= 0 && data.reviewCount <= 1000)");
    expect(rulesText).toContain(
      "['status', 'evidencePassed', 'failedAssessmentAttempts', 'lastMasteredAt', 'nextReviewAt', 'reviewCount', 'updatedAt']",
    );
    expect(rulesText).toContain("data.kind in ['grant', 'purchase', 'ai_explain', 'ai_hint', 'stt']");
    expect(rulesText).toContain(
      "data.keys().hasOnly(['userId', 'topicId', 'question', 'lessonTitle', 'beats', 'initialLabSnapshot', 'createdAt'])",
    );
    expect(rulesText).toContain("(!('initialLabSnapshot' in data) || isValidLabSnapshot(data.initialLabSnapshot))");
  });

  it("keeps public shares and share ownership server-only while leaving owner rules intact", () => {
    const publicShareBlock = rulesText.slice(
      rulesText.indexOf("match /public_shares/{shareId}"),
      rulesText.indexOf("match /share_ownership/{shareId}"),
    );
    const ownershipBlock = rulesText.slice(rulesText.indexOf("match /share_ownership/{shareId}"));
    expect(publicShareBlock).toContain("allow read, write: if false;");
    expect(ownershipBlock).toContain("allow read, write: if false;");
    // No client-facing rule under /users/{userId} is widened for sharing.
    expect(rulesText).not.toContain("public_shares/{shareId}.ownerUid");
    expect(rulesText).toContain("allow get: if isValidId(userId) && isOwner(userId);");
    expect(rulesText).toContain("incoming().diff(existing()).affectedKeys().hasOnly(['displayName', 'updatedAt'])");
  });
});
