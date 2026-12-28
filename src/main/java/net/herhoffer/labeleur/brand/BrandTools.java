package net.herhoffer.labeleur.brand;

import java.util.List;

import io.quarkiverse.mcp.server.Tool;
import net.herhoffer.labeleur.brand.BrandService.BrandView;

/** Brand identities over MCP, so a client can assign records to them. */
public class BrandTools
{
	/** As one JSON object, not one MCP content per brand. */
	public record Found(List<BrandView> brands)
	{
	}

	private final BrandService brands;

	BrandTools(BrandService brands)
	{
		this.brands = brands;
	}

	@Tool(name = "list_brands", description = "The user's brand identities: who a label prints as (name, return address, logo), for example the person, their company or their band. Every record has one, in its brandId field; new records get the one marked default. They are edited in the web app's Preferences.")
	Found listBrands()
	{
		return new Found(brands.list());
	}
}
