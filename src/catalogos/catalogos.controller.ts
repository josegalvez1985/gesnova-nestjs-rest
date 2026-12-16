import { Controller, Get } from "@nestjs/common";
import { CatalogosService } from "./catalogos.service";

@Controller()
export class CatalogosController {
  constructor(private readonly servicio: CatalogosService) {}

  @Get("roles")
  roles() {
    return this.servicio.roles();
  }

  @Get("categorias")
  categorias() {
    return this.servicio.categorias();
  }
}
