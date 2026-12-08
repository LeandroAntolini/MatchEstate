# MatchEstate CRM - AI Rules & Tech Stack

## Tech Stack
- **React 19 & TypeScript**: Core framework for building a type-safe and modern user interface.
- **Vite**: High-performance build tool and development server.
- **Tailwind CSS 4**: Utility-first CSS framework for responsive and consistent styling.
- **Zustand**: Lightweight state management for global application state (user, agency, UI).
- **React Router 7**: Standard library for client-side routing and navigation.
- **TanStack Query**: Powerful data synchronization and caching for server-side state.
- **Lucide React**: Comprehensive icon library for a clean and modern UI.
- **Framer Motion**: Advanced animation library for smooth transitions and interactive elements.
- **React Leaflet**: Integration for interactive maps and geographic data visualization.
- **Recharts**: Specialized library for building responsive charts and dashboard analytics.

## Library Usage Rules
- **Styling**: Use **Tailwind CSS** classes exclusively for all layouts and components. Avoid writing raw CSS unless it's for third-party library overrides (e.g., Leaflet).
- **Icons**: Always use **Lucide React** for iconography to maintain visual consistency.
- **State Management**: Use **Zustand** for global UI state (like sidebar toggles) and **TanStack Query** for any data fetching or synchronization with external sources.
- **Forms**: Use **React Hook Form** in combination with **Zod** for form handling and schema-based validation.
- **Animations**: Use **Framer Motion** (`motion` components) for page transitions, modal entries, and hover effects.
- **Maps**: Use **React Leaflet** for any feature involving property locations or client interest areas.
- **Charts**: Use **Recharts** for all data visualization on the Dashboard or performance pages.
- **AI Features**: Utilize the **@google/genai** package for implementing intelligent matching logic or generative text features.
- **Utility Functions**: Place reusable logic in `src/lib/utils.ts` and use the `cn` helper for conditional Tailwind classes.