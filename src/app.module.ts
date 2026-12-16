import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { AppController } from "./app.controller";
import { AppService } from "./app.service";
import { DatabaseModule } from "./database/database.module";
import { DatabaseController } from "./database/database.controller";
import { AuthModule } from "./auth/auth.module";
import { ActividadesModule } from "./actividades/actividades.module";
import { CatalogosModule } from "./catalogos/catalogos.module";
import { ClientesModule } from "./clientes/clientes.module";
import { EmpresaModule } from "./empresa/empresa.module";
import { EquiposModule } from "./equipos/equipos.module";
import { LecturasModule } from "./lecturas/lecturas.module";
import { MantenimientosModule } from "./mantenimientos/mantenimientos.module";
import { OrdenesModule } from "./ordenes/ordenes.module";
import { ProductosModule } from "./productos/productos.module";
import { ProveedoresModule } from "./proveedores/proveedores.module";
import { ServiciosModule } from "./servicios/servicios.module";
import { SucursalesModule } from "./sucursales/sucursales.module";
import { TecnicosModule } from "./tecnicos/tecnicos.module";
import { UsuariosModule } from "./usuarios/usuarios.module";

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    DatabaseModule,
    AuthModule,
    CatalogosModule,
    EmpresaModule,
    SucursalesModule,
    ClientesModule,
    ProveedoresModule,
    ServiciosModule,
    TecnicosModule,
    ProductosModule,
    EquiposModule,
    OrdenesModule,
    MantenimientosModule,
    ActividadesModule,
    LecturasModule,
    UsuariosModule,
  ],
  controllers: [AppController, DatabaseController],
  providers: [AppService],
})
export class AppModule {}
