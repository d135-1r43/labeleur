<#-- Links to the legal pages of labeleur.com (frontend/src/legal.ts). Other installations don't have them. -->
<#macro content>
<#assign app = properties.appUrl!''>
<#if app == 'https://labeleur.com' || app?starts_with('http://localhost')>
<nav class="lc-legal">
    <a href="${app}/impressum" target="_blank" rel="noopener">${msg("legalImprint")}</a>
    <a href="${app}/datenschutz" target="_blank" rel="noopener">${msg("legalPrivacy")}</a>
</nav>
</#if>
</#macro>
