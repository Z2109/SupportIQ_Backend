
import prisma from "../config/prisma.js";

// ============================================
// REUSABLE HELPERS
// ============================================

// Verify active organization membership
const verifyOrganizationMembership = async (userId, organizationId) => {
  if (!userId || !organizationId) {
    return false;
  }

  const membership = await prisma.organizationMember.findUnique({
    where: {
      userId_organizationId: {
        userId,
        organizationId,
      },
    },
    select: {
      id: true,
      status: true,
    },
  });

  return membership?.status === "ACTIVE";
};

// Standard customer response fields
const customerSelect = {
  id: true,
  organizationId: true,
  name: true,
  email: true,
  phone: true,
  company: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
};

// ============================================
// 1. CREATE CUSTOMER
// ============================================

export const createCustomer = async (req, res) => {
  try {
    const { organizationId, name, email, phone, company } = req.body;
    const userId = req.user?.id;

    // Authentication
    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    // Organization membership
    const isMember = await verifyOrganizationMembership(
      userId,
      organizationId
    );

    if (!isMember) {
      return res.status(403).json({
        success: false,
        message: "You are not an active member of this organization",
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    // Check duplicate customer
    const existingCustomer = await prisma.customer.findUnique({
      where: {
        organizationId_email: {
          organizationId,
          email: normalizedEmail,
        },
      },
    });

    if (existingCustomer) {
      return res.status(409).json({
        success: false,
        message: "Customer with this email already exists",
      });
    }

    // Create customer
    const customer = await prisma.customer.create({
      data: {
        organizationId,
        name: name.trim(),
        email: normalizedEmail,
        phone: phone?.trim() || null,
        company: company?.trim() || null,
        isActive: true,
      },
      select: customerSelect,
    });

    return res.status(201).json({
      success: true,
      message: "Customer created successfully",
      data: customer,
    });

  } catch (error) {
    console.error("Create customer error:", error);

    if (error.code === "P2002") {
      return res.status(409).json({
        success: false,
        message: "Customer with this email already exists",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Failed to create customer",
    });
  }
};

// ============================================
// 2. GET ALL CUSTOMERS
// ============================================

export const getCustomers = async (req, res) => {
  try {
    const userId = req.user?.id;

    const {
      organizationId,
      search,
      isActive,
      page = "1",
      limit = "10",
      sortBy = "createdAt",
      order = "desc",
    } = req.query;

    // Authentication
    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    // Validate pagination
    const currentPage = Number(page);
    const pageSize = Number(limit);

    if (
      !Number.isInteger(currentPage) ||
      !Number.isInteger(pageSize) ||
      currentPage < 1 ||
      pageSize < 1 ||
      pageSize > 100
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid pagination parameters",
      });
    }

    // Validate sorting
    const allowedSortFields = [
      "name",
      "email",
      "createdAt",
      "updatedAt",
    ];

    if (
      !allowedSortFields.includes(sortBy) ||
      !["asc", "desc"].includes(order)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid sorting parameters",
      });
    }

    // Organization membership
    const isMember = await verifyOrganizationMembership(
      userId,
      organizationId
    );

    if (!isMember) {
      return res.status(403).json({
        success: false,
        message: "You are not an active member of this organization",
      });
    }

    // Build filters
    const where = {
      organizationId,
    };

    // Search by name, email, phone or company
    if (search?.trim()) {
      where.OR = [
        {
          name: {
            contains: search.trim(),
            mode: "insensitive",
          },
        },
        {
          email: {
            contains: search.trim(),
            mode: "insensitive",
          },
        },
        {
          phone: {
            contains: search.trim(),
          },
        },
        {
          company: {
            contains: search.trim(),
            mode: "insensitive",
          },
        },
      ];
    }

    // Filter by active status
    if (isActive !== undefined) {
      if (!["true", "false"].includes(isActive)) {
        return res.status(400).json({
          success: false,
          message: "isActive must be true or false",
        });
      }

      where.isActive = isActive === "true";
    }

    // Fetch customers and total count
    const [customers, totalCustomers] = await prisma.$transaction([
      prisma.customer.findMany({
        where,
        select: {
          ...customerSelect,
          _count: {
            select: {
              tickets: true,
            },
          },
        },
        orderBy: {
          [sortBy]: order,
        },
        skip: (currentPage - 1) * pageSize,
        take: pageSize,
      }),

      prisma.customer.count({
        where,
      }),
    ]);

    const totalPages = Math.ceil(totalCustomers / pageSize);

    return res.status(200).json({
      success: true,
      message: "Customers fetched successfully",
      data: {
        customers,
        pagination: {
          currentPage,
          limit: pageSize,
          totalCustomers,
          totalPages,
          hasNextPage: currentPage < totalPages,
          hasPreviousPage: currentPage > 1,
        },
      },
    });

  } catch (error) {
    console.error("Get customers error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch customers",
    });
  }
};

// ============================================
// 3. GET SINGLE CUSTOMER
// ============================================

export const getSingleCustomer = async (req, res) => {
  try {
    const { customerId } = req.params;
    const { organizationId } = req.query;
    const userId = req.user?.id;

    // Authentication
    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    // Organization membership
    const isMember = await verifyOrganizationMembership(
      userId,
      organizationId
    );

    if (!isMember) {
      return res.status(403).json({
        success: false,
        message: "You are not an active member of this organization",
      });
    }

    // Find customer
    const customer = await prisma.customer.findFirst({
      where: {
        id: customerId,
        organizationId,
      },
      select: {
        ...customerSelect,
        _count: {
          select: {
            tickets: true,
          },
        },
      },
    });

    if (!customer) {
      return res.status(404).json({
        success: false,
        message: "Customer not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Customer fetched successfully",
      data: customer,
    });

  } catch (error) {
    console.error("Get single customer error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch customer",
    });
  }
};

// ============================================
// 4. UPDATE CUSTOMER
// ============================================

export const updateCustomer = async (req, res) => {
  try {
    const { customerId } = req.params;
    const { organizationId, name, email, phone, company } = req.body;
    const userId = req.user?.id;

    // Authentication
    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    // Organization membership
    const isMember = await verifyOrganizationMembership(
      userId,
      organizationId
    );

    if (!isMember) {
      return res.status(403).json({
        success: false,
        message: "You are not an active member of this organization",
      });
    }

    // Find customer
    const existingCustomer = await prisma.customer.findFirst({
      where: {
        id: customerId,
        organizationId,
      },
    });

    if (!existingCustomer) {
      return res.status(404).json({
        success: false,
        message: "Customer not found",
      });
    }

    if (!existingCustomer.isActive) {
      return res.status(400).json({
        success: false,
        message: "Inactive customers cannot be updated",
      });
    }

    // Build update object using only supplied fields
    const updateData = {};

    if (name !== undefined) {
      updateData.name = name.trim();
    }

    if (email !== undefined) {
      updateData.email = email.trim().toLowerCase();
    }

    if (phone !== undefined) {
      updateData.phone = phone?.trim() || null;
    }

    if (company !== undefined) {
      updateData.company = company?.trim() || null;
    }

    if (Object.keys(updateData).length === 0) {
      return res.status(400).json({
        success: false,
        message: "Provide at least one field to update",
      });
    }

    // Update customer
    const updatedCustomer = await prisma.customer.update({
      where: {
        id: customerId,
      },
      data: updateData,
      select: customerSelect,
    });

    return res.status(200).json({
      success: true,
      message: "Customer updated successfully",
      data: updatedCustomer,
    });

  } catch (error) {
    console.error("Update customer error:", error);

    if (error.code === "P2002") {
      return res.status(409).json({
        success: false,
        message: "Another customer with this email already exists",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Failed to update customer",
    });
  }
};

// ============================================
// 5. DEACTIVATE CUSTOMER (SOFT DELETE)
// ============================================

export const deleteCustomer = async (req, res) => {
  try {
    const { customerId } = req.params;
    const { organizationId } = req.body;
    const userId = req.user?.id;

    // Authentication
    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    // Organization membership
    const isMember = await verifyOrganizationMembership(
      userId,
      organizationId
    );

    if (!isMember) {
      return res.status(403).json({
        success: false,
        message: "You are not an active member of this organization",
      });
    }

    // Find customer
    const customer = await prisma.customer.findFirst({
      where: {
        id: customerId,
        organizationId,
      },
    });

    if (!customer) {
      return res.status(404).json({
        success: false,
        message: "Customer not found",
      });
    }

    if (!customer.isActive) {
      return res.status(400).json({
        success: false,
        message: "Customer is already inactive",
      });
    }

    // Deactivate customer
    const deactivatedCustomer = await prisma.customer.update({
      where: {
        id: customerId,
      },
      data: {
        isActive: false,
      },
      select: customerSelect,
    });

    return res.status(200).json({
      success: true,
      message: "Customer deactivated successfully",
      data: deactivatedCustomer,
    });

  } catch (error) {
    console.error("Deactivate customer error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to deactivate customer",
    });
  }
};

// ============================================
// 6. GET CUSTOMER TICKET HISTORY
// ============================================

export const getCustomerTicketHistory = async (req, res) => {
  try {
    const { customerId } = req.params;
    const {
      organizationId,
      page = "1",
      limit = "10",
    } = req.query;

    const userId = req.user?.id;

    // Authentication
    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    // Validate pagination
    const currentPage = Number(page);
    const pageSize = Number(limit);

    if (
      !Number.isInteger(currentPage) ||
      !Number.isInteger(pageSize) ||
      currentPage < 1 ||
      pageSize < 1 ||
      pageSize > 100
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid pagination parameters",
      });
    }

    // Organization membership
    const isMember = await verifyOrganizationMembership(
      userId,
      organizationId
    );

    if (!isMember) {
      return res.status(403).json({
        success: false,
        message: "You are not an active member of this organization",
      });
    }

    // Verify customer belongs to organization
    const customer = await prisma.customer.findFirst({
      where: {
        id: customerId,
        organizationId,
      },
      select: {
        id: true,
        name: true,
        email: true,
        isActive: true,
      },
    });

    if (!customer) {
      return res.status(404).json({
        success: false,
        message: "Customer not found",
      });
    }

    // Fetch ticket history
    const [tickets, totalTickets] = await prisma.$transaction([
      prisma.ticket.findMany({
        where: {
          customerId,
          organizationId,
        },
        include: {
          assignedTo: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
          createdBy: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
          _count: {
            select: {
              messages: true,
            },
          },
        },
        orderBy: {
          createdAt: "desc",
        },
        skip: (currentPage - 1) * pageSize,
        take: pageSize,
      }),

      prisma.ticket.count({
        where: {
          customerId,
          organizationId,
        },
      }),
    ]);

    const totalPages = Math.ceil(totalTickets / pageSize);

    return res.status(200).json({
      success: true,
      message: "Customer ticket history fetched successfully",
      data: {
        customer,
        tickets,
        pagination: {
          currentPage,
          limit: pageSize,
          totalTickets,
          totalPages,
          hasNextPage: currentPage < totalPages,
          hasPreviousPage: currentPage > 1,
        },
      },
    });

  } catch (error) {
    console.error("Get customer ticket history error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch customer ticket history",
    });
  }
};
