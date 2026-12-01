<script setup lang="ts">
import { useSiteContentStore } from '@/stores/siteContent';
import { assetUrl } from '@/utils/images';
import { computed, nextTick, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { fetchCategories } from '@/services/catalog.service';
import { useBookingStore } from '@/stores/booking';
import { applyStaggerReveal } from '@/composables/useStaggerReveal';
import { refreshScroll, scrollToElement } from '@/composables/useSmoothScroll';
import type { Service, ServiceCategory } from '@/types';
import CategoryAccordion from '@/components/CategoryAccordion.vue';
import LoadingState from '@/components/LoadingState.vue';
import EmptyState from '@/components/EmptyState.vue';
import BookingSummaryBar from '@/components/BookingSummaryBar.vue';
import PageHeroBand from '@/components/PageHeroBand.vue';
const site = useSiteContentStore();

const categories = ref<ServiceCategory[]>([]);
const loading = ref(true);
const error = ref<string | null>(null);
const booking = useBookingStore();
const router = useRouter();

async function load() {
  loading.value = true;
  error.value = null;
  try {
    const { categories: data } = await fetchCategories();
    categories.value = data;
  } catch {
    error.value = 'Não foi possível carregar os serviços agora. Tente novamente em instantes.';
  } finally {
    loading.value = false;
  }
  await nextTick();
  applyStaggerReveal('.services-page__list', '.accordion');
  refreshScroll();
}

onMounted(load);

function handleSelect(service: Service) {
  booking.toggleService(service);
}

function goToBooking() {
  booking.confirmServices();
  router.push('/agendar');
}

function jumpToCategory(category: ServiceCategory) {
  scrollToElement(`#category-${category.id}`);
}

const totalServices = computed(() => categories.value.reduce((sum, c) => sum + c.services.length, 0));
</script>

<template>
  <div class="services-page">
    <PageHeroBand
      eyebrow="Catálogo"
      :title="site.get('services.title')"
      :description="site.get('services.description')"
      :image="assetUrl(site.get('services.image'))"
      image-alt="Profissional preparando uma limpeza de pele"
    />

    <div class="container services-page__body">
      <LoadingState v-if="loading" label="Carregando serviços…" />
      <EmptyState
        v-else-if="error"
        title="Algo deu errado"
        :description="error"
        action-label="Tentar novamente"
        @action="load"
      />
      <EmptyState v-else-if="!categories.length" title="Nenhum serviço publicado ainda." />
      <template v-else>
        <div class="services-page__intro">
          <p class="services-page__count">
            {{ categories.length }} {{ categories.length === 1 ? 'categoria' : 'categorias' }} ·
            {{ totalServices }} {{ totalServices === 1 ? 'serviço disponível' : 'serviços disponíveis' }}
          </p>
          <nav v-if="categories.length > 1" class="services-page__chips" aria-label="Ir para categoria">
            <button
              v-for="category in categories"
              :key="category.id"
              type="button"
              class="services-page__chip"
              @click="jumpToCategory(category)"
            >
              {{ category.name }}
            </button>
          </nav>
        </div>
        <div class="services-page__list">
          <CategoryAccordion
            v-for="category in categories"
            :key="category.id"
            :category="category"
            :selected-ids="booking.selectedIds"
            :default-open="categories[0]?.id === category.id"
            @select-service="handleSelect"
          />
        </div>
      </template>
    </div>

    <BookingSummaryBar ctaLabel="Continuar" @continue="goToBooking" />
  </div>
</template>

<style scoped>
.services-page__body {
  padding-top: var(--space-6);
}

.services-page__intro {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  margin-bottom: var(--space-5);
}

.services-page__count {
  font-size: max(0.9rem, 13px);
  color: var(--color-ink-muted);
  white-space: nowrap;
}

.services-page__chips {
  /* Quebra em linhas em vez de rolar de lado: na rolagem, o último chip
     ficava cortado na borda da tela e lia como texto cortado. */
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.services-page__chip {
  font-family: inherit;
  font-size: max(0.82rem, 13px);
  font-weight: 600;
  color: var(--color-rose-900);
  background: var(--color-rose-100);
  border: 1px solid transparent;
  border-radius: var(--radius-pill);
  padding: 7px 16px;
  cursor: pointer;
  transition: background var(--duration-fast) var(--ease-standard), border-color var(--duration-fast) var(--ease-standard), transform var(--duration-fast) var(--ease-standard);
}

.services-page__chip:hover {
  border-color: var(--color-rose-500);
  transform: translateY(-1px);
}

.services-page__list {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  padding-bottom: var(--space-8);
}
</style>
