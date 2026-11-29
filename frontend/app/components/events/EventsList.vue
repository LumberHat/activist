<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<template>
  <div>
    <!-- Feeds have no standard keyboard convention, so the shortcuts are described. -->
    <p :id="helpId" class="sr-only">
      {{ t("i18n.components.events_list.keyboard_help") }}
    </p>
    <div
      ref="list"
      @keydown.ctrl.end.prevent="focusOutside('after')"
      @keydown.ctrl.home.prevent="focusOutside('before')"
      :aria-busy="busy"
      :aria-describedby="helpId"
      :aria-label="label"
      :aria-labelledby="labelledby"
      role="feed"
    >
      <article
        v-for="(event, index) in events ?? []"
        :key="event.id"
        :ref="(element) => (cards[index] = element as HTMLElement | null)"
        @keydown.page-down.prevent="focusCard(index + 1)"
        @keydown.page-up.prevent="focusCard(index - 1)"
        :aria-describedby="descriptionId(event.id)"
        :aria-labelledby="titleId(event.id)"
        :aria-posinset="index + 1"
        :aria-setsize="events?.length || 0"
        class="space-y-6 pb-6 pt-3 md:pt-4"
        tabindex="0"
      >
        <CardSearchResultEntityEvent
          :descriptionId="descriptionId(event.id)"
          :event="event"
          :isPrivate="false"
          :titleId="titleId(event.id)"
        />
      </article>
    </div>
  </div>
</template>

<script setup lang="ts">
// The feed must have an accessible name: at least one of `label` or `labelledby`.
type AccessibleName =
  | { label: string; labelledby?: string }
  | { labelledby: string; label?: string };

defineProps<
  {
    events?: CommunityEvent[];
    busy?: boolean;
  } & AccessibleName
>();

const { t } = useI18n();
const { getFocusableElements } = useGetFocusableElements();

// Unique per list instance, so two feeds on one page never share ids.
const listId = useId();
const titleId = (eventId: string) => `${listId}-event-${eventId}-title`;
const helpId = `${listId}-keyboard-help`;
const descriptionId = (eventId: string) =>
  `${listId}-event-${eventId}-description`;

const cards = ref<(HTMLElement | null)[]>([]);
const list = ref<HTMLElement | null>(null);

const focusCard = (index: number) => {
  const card = cards.value[index];
  if (!card) return;
  card.focus();
  card.scrollIntoView({ block: "center" });
};

const focusOutside = (direction: "after" | "before") => {
  const feed = list.value;
  if (!feed) return;
  const focusableElements = getFocusableElements().filter(
    (element) =>
      !feed.contains(element) &&
      (direction === "after"
        ? feed.compareDocumentPosition(element) &
          Node.DOCUMENT_POSITION_FOLLOWING
        : feed.compareDocumentPosition(element) &
          Node.DOCUMENT_POSITION_PRECEDING)
  );

  const target =
    direction === "after" ? focusableElements[0] : focusableElements.at(-1);
  target?.focus();
};
</script>
