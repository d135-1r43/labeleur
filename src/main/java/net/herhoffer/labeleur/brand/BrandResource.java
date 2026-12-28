package net.herhoffer.labeleur.brand;

import java.util.List;
import java.util.Locale;
import java.util.Set;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.ws.rs.BadRequestException;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.DELETE;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.HeaderParam;
import jakarta.ws.rs.NotFoundException;
import jakarta.ws.rs.PUT;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.WebApplicationException;
import jakarta.ws.rs.core.Response;
import net.herhoffer.labeleur.brand.BrandService.BrandEdit;
import net.herhoffer.labeleur.brand.BrandService.BrandView;
import net.herhoffer.labeleur.records.RecordEntity;
import org.eclipse.microprofile.openapi.annotations.Operation;
import org.eclipse.microprofile.openapi.annotations.tags.Tag;
import org.jboss.resteasy.reactive.RestPath;

/**
 * Who labels print as. An account starts with the sample organisation as its
 * only brand identity.
 */
@Path("/brands")
@Tag(name = "Brand identities")
public class BrandResource
{
	static final int MAX_LOGO_BYTES = 2 * 1024 * 1024;
	static final Set<String> LOGO_TYPES = Set.of("image/png", "image/jpeg", "image/gif", "image/webp", "image/svg+xml");

	private final BrandService brands;

	BrandResource(BrandService brands)
	{
		this.brands = brands;
	}

	@GET
	@Operation(summary = "The account's brand identities, in the order they were added")
	public List<BrandView> list()
	{
		return brands.list();
	}

	@PUT
	@Path("/{id}")
	@Operation(summary = "Create a brand identity, or change its name and address")
	public BrandView put(@RestPath @Pattern(regexp = RecordEntity.ID_PATTERN) String id, @Valid @NotNull BrandEdit edit)
	{
		return brands.put(id, edit);
	}

	@DELETE
	@Path("/{id}")
	@Operation(summary = "Remove a brand identity; its records go to the default one, which can't be removed")
	public void delete(@RestPath String id)
	{
		brands.delete(id);
	}

	@PUT
	@Path("/{id}/default")
	@Operation(summary = "Make this the brand identity new records get")
	public BrandView makeDefault(@RestPath String id)
	{
		return brands.makeDefault(id);
	}

	@GET
	@Path("/{id}/logo")
	@Produces("image/*")
	@Operation(summary = "The logo, as uploaded")
	public Response logo(@RestPath String id)
	{
		Brand b = brands.get(id);
		if (b.logo == null) throw new NotFoundException("No logo uploaded");
		return Response.ok(b.logo, b.logoType)
			// An SVG opened on its own must not run scripts in this origin.
			.header("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; sandbox")
			.header("X-Content-Type-Options", "nosniff")
			.header("Cache-Control", "private, no-cache")
			.build();
	}

	@PUT
	@Path("/{id}/logo")
	@Consumes("image/*")
	@Operation(summary = "Upload the logo: PNG, JPEG, GIF, WebP or SVG, up to 2 MB")
	public BrandView putLogo(@RestPath String id, @HeaderParam("Content-Type") String type, byte[] image)
	{
		String mediaType = type == null ? "" : type.split(";")[0].strip().toLowerCase(Locale.ROOT);
		if (!LOGO_TYPES.contains(mediaType)) throw new WebApplicationException("Upload a PNG, JPEG, GIF, WebP or SVG image", Response.Status.UNSUPPORTED_MEDIA_TYPE);
		if (image == null || image.length == 0) throw new BadRequestException("The image is empty");
		if (image.length > MAX_LOGO_BYTES) throw new WebApplicationException("The logo is larger than 2 MB", Response.Status.REQUEST_ENTITY_TOO_LARGE);
		return brands.setLogo(id, image, mediaType);
	}

	@DELETE
	@Path("/{id}/logo")
	@Operation(summary = "Remove the logo")
	public BrandView deleteLogo(@RestPath String id)
	{
		return brands.setLogo(id, null, null);
	}
}
