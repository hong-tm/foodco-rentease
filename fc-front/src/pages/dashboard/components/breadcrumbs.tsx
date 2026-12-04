import React from 'react'
import { Link, useLocation } from '@tanstack/react-router'

import {
  Breadcrumb,
  BreadcrumbEllipsis,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb'

export default function Breadcrumbs() {
  const location = useLocation()

  const crumbNameMap: { [key: string]: string } = {
    dashboard: 'Dashboard',
    'change-password': 'Change Password',
    feedback: 'Feedback',
    account: 'Account',
    admin: 'Admin',
    'tenant-information': 'Tenants',
    'stall-availability': 'Stall availability',
    'admin-dashboard': 'Overview',
    'user-appointment': 'Appointments',
    'user-dashboard': 'User Dashboard',
    'rental-dashboard': 'Your stalls',
    'admin-appointment': 'Stall appointments',
    'payment-success': 'Payment',
    'send-feedback': 'Send feedback',
    'admin-report': 'Financial report',
    'rental-report': 'Payment records',
    'user-report': 'Payment records',
    'stall-payment': 'Utilities',
    'stall-utilities': 'Utilities',
  }

  let currentLink = ''
  const pathnames = location.pathname.split('/').filter((x) => x)

  const crumbs = pathnames.map((crumb, index) => {
    currentLink += `/${crumb}`
    const isLast = index === pathnames.length - 1
    const crumbName = crumbNameMap[crumb] || crumb

    return (
      <React.Fragment key={crumb}>
        <BreadcrumbItem className={isLast ? undefined : 'hidden md:block'}>
          {isLast ? (
            <BreadcrumbPage>{crumbName}</BreadcrumbPage>
          ) : (
            <BreadcrumbLink asChild>
              <Link to={currentLink}>{crumbName}</Link>
            </BreadcrumbLink>
          )}
        </BreadcrumbItem>
        {!isLast && (
          <BreadcrumbSeparator
            className="hidden md:block"
            key={`separator-${index}`}
          />
        )}
      </React.Fragment>
    )
  })

  if (crumbs.length > 3) {
    const firstCrumb = crumbs[0]
    const lastCrumb = crumbs[crumbs.length - 1]
    const ellipsis = (
      <BreadcrumbItem key="ellipsis">
        <BreadcrumbEllipsis />
      </BreadcrumbItem>
    )

    return (
      <Breadcrumb>
        <BreadcrumbList>
          {firstCrumb}
          {ellipsis}
          {lastCrumb}
        </BreadcrumbList>
      </Breadcrumb>
    )
  }

  return (
    <Breadcrumb>
      <BreadcrumbList>{crumbs}</BreadcrumbList>
    </Breadcrumb>
  )
}
