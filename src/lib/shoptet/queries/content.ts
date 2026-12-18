import { graphql } from "../gql";

// Measured with scripts/gql.py (CS), ~100-130 ms. Costs: page 70, section with 5 articles 88,
// article 70, mentioned products (4) 70. A blog page render stays under 300 points.
export const PageDocument = graphql(`
  query ContentPage($indexName: String!) {
    page(input: { indexName: $indexName }) {
      title
      indexName
      url
      description
      metaTitle
      metaDescription
      ogImage
    }
  }
`);

// Cost 91 for 3 articles; image and shortDescription are the only per-article extras.
export const SectionDocument = graphql(`
  query ContentSection($indexName: String!, $page: Int!, $perPage: Int!) {
    section(input: { indexName: $indexName }) {
      title
      indexName
      url
      description
      metaTitle
      metaDescription
      articles(input: { page: $page, perPage: $perPage }) {
        pageInfo {
          page
          totalPages
          totalCount
        }
        edges {
          node {
            title
            indexName
            url
            shortDescription
            publishDate
            image {
              ...ImageFields
            }
          }
        }
      }
    }
  }
`);

// Cost 70: one article with its section.
export const ArticleDocument = graphql(`
  query ContentArticle($indexName: String!) {
    sectionArticle(input: { indexName: $indexName }) {
      title
      indexName
      url
      shortDescription
      description
      publishDate
      changeDate
      ogImageUrl
      metaTitle
      metaDescription
      image {
        ...ImageFields
      }
      section {
        title
        indexName
        url
      }
    }
  }
`);

// "Věci z článku": a lean product row (name, photo, price range). Cost 70 for four products.
export const MentionedProductsDocument = graphql(`
  query MentionedProducts($indexNames: [String!]!) {
    products(input: { indexNames: $indexNames }) {
      name
      indexName
      url
      image {
        ...ImageFields
      }
      priceRange {
        min {
          ...MoneyFields
        }
        max {
          ...MoneyFields
        }
      }
    }
  }
`);
